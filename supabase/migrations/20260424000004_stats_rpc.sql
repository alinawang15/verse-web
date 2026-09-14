-- Server-side aggregations for the Stats tab.
-- All functions are `security invoker` so RLS applies — users only see their own rows.

-- ========== Summary stats for a date range ==========
create or replace function public.get_user_stats(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  total_pages int,
  total_minutes int,
  session_count int,
  avg_pace numeric
)
language sql
security invoker
stable
as $$
  select
    coalesce(sum(pages_read), 0)::int as total_pages,
    coalesce(sum(duration_minutes), 0)::int as total_minutes,
    count(*)::int as session_count,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(pages_read), 0) > 0
        then round((sum(pages_read)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_pace
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end;
$$;

-- ========== Pages per day (for bar chart + heatmap) ==========
create or replace function public.get_daily_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  day date,
  pages int,
  minutes int,
  session_count int
)
language sql
security invoker
stable
as $$
  select
    (created_at at time zone 'UTC')::date as day,
    coalesce(sum(pages_read), 0)::int as pages,
    coalesce(sum(duration_minutes), 0)::int as minutes,
    count(*)::int as session_count
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
  group by day
  order by day;
$$;

-- ========== Pages per week (for trend chart) ==========
create or replace function public.get_weekly_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  week_start date,
  pages int,
  minutes int,
  avg_pace numeric
)
language sql
security invoker
stable
as $$
  select
    date_trunc('week', created_at at time zone 'UTC')::date as week_start,
    coalesce(sum(pages_read), 0)::int as pages,
    coalesce(sum(duration_minutes), 0)::int as minutes,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(pages_read), 0) > 0
        then round((sum(pages_read)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_pace
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
  group by week_start
  order by week_start;
$$;

-- ========== Personal records ==========
-- Includes longest consecutive-day streak via the classic
-- `row_number() over (order by d) - d` grouping trick.
create or replace function public.get_personal_records(
  p_user_id uuid
) returns table (
  max_pages_session int,
  longest_duration_min int,
  fastest_pace numeric,
  max_pages_week int,
  longest_streak_days int
)
language sql
security invoker
stable
as $$
  with sessions as (
    select *
    from public.reading_sessions
    where user_id = p_user_id
  ),
  weeks as (
    select
      date_trunc('week', created_at at time zone 'UTC')::date as week_start,
      sum(pages_read) as pages
    from sessions
    group by week_start
  ),
  distinct_days as (
    select distinct (created_at at time zone 'UTC')::date as d
    from sessions
  ),
  streak_groups as (
    select
      d,
      (d - (row_number() over (order by d))::int) as grp
    from distinct_days
  ),
  streak_lengths as (
    select count(*)::int as len
    from streak_groups
    group by grp
  )
  select
    coalesce((select max(pages_read) from sessions), 0)::int as max_pages_session,
    coalesce((select max(duration_minutes) from sessions), 0)::int as longest_duration_min,
    (
      select max(pages_per_hour)
      from sessions
      where duration_minutes >= 30 and pages_per_hour is not null
    ) as fastest_pace,
    coalesce((select max(pages) from weeks), 0)::int as max_pages_week,
    coalesce((select max(len) from streak_lengths), 0)::int as longest_streak_days;
$$;

grant execute on function public.get_user_stats(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_daily_pages(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_weekly_pages(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_personal_records(uuid) to authenticated;
