-- Extend stats RPCs so the client can render either pages or verses based on
-- the user's unit preference. Imported sessions are excluded from all metrics
-- here — their synthetic 0-minute duration would poison pace averages and
-- give Goodreads migrators an outsized head-start on streaks/records.

drop function if exists public.get_user_stats(uuid, timestamptz, timestamptz);

create or replace function public.get_user_stats(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  total_pages int,
  total_verses numeric,
  total_minutes int,
  session_count int,
  avg_pace numeric,
  avg_verses_per_hour numeric
)
language sql
security invoker
stable
as $$
  select
    coalesce(sum(pages_read), 0)::int as total_pages,
    coalesce(round(sum(verses)::numeric, 1), 0) as total_verses,
    coalesce(sum(duration_minutes), 0)::int as total_minutes,
    count(*)::int as session_count,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(pages_read), 0) > 0
        then round((sum(pages_read)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_pace,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(verses), 0) > 0
        then round((sum(verses)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_verses_per_hour
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
    and coalesce(is_imported, false) = false;
$$;

drop function if exists public.get_daily_pages(uuid, timestamptz, timestamptz);

create or replace function public.get_daily_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  day date,
  pages int,
  verses numeric,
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
    coalesce(round(sum(verses)::numeric, 1), 0) as verses,
    coalesce(sum(duration_minutes), 0)::int as minutes,
    count(*)::int as session_count
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
    and coalesce(is_imported, false) = false
  group by day
  order by day;
$$;

drop function if exists public.get_weekly_pages(uuid, timestamptz, timestamptz);

create or replace function public.get_weekly_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  week_start date,
  pages int,
  verses numeric,
  minutes int,
  avg_pace numeric,
  avg_verses_per_hour numeric
)
language sql
security invoker
stable
as $$
  select
    date_trunc('week', created_at at time zone 'UTC')::date as week_start,
    coalesce(sum(pages_read), 0)::int as pages,
    coalesce(round(sum(verses)::numeric, 1), 0) as verses,
    coalesce(sum(duration_minutes), 0)::int as minutes,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(pages_read), 0) > 0
        then round((sum(pages_read)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_pace,
    case
      when coalesce(sum(duration_minutes), 0) > 0 and coalesce(sum(verses), 0) > 0
        then round((sum(verses)::numeric / (sum(duration_minutes)::numeric / 60.0))::numeric, 1)
      else null
    end as avg_verses_per_hour
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
    and coalesce(is_imported, false) = false
  group by week_start
  order by week_start;
$$;

drop function if exists public.get_personal_records(uuid);

create or replace function public.get_personal_records(
  p_user_id uuid
) returns table (
  max_pages_session int,
  max_verses_session numeric,
  longest_duration_min int,
  fastest_pace numeric,
  fastest_verses_per_hour numeric,
  max_pages_week int,
  max_verses_week numeric,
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
      and coalesce(is_imported, false) = false
  ),
  weeks as (
    select
      date_trunc('week', created_at at time zone 'UTC')::date as week_start,
      sum(pages_read) as pages,
      sum(verses) as verses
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
    coalesce((select round(max(verses)::numeric, 1) from sessions), 0) as max_verses_session,
    coalesce(
      (select max(duration_minutes)
         from sessions
        where format is distinct from 'audiobook'),
      0
    )::int as longest_duration_min,
    (
      select max(pages_per_hour)
      from sessions
      where duration_minutes >= 5
        and pages_read >= 3
        and format is distinct from 'audiobook'
        and pages_per_hour is not null
    ) as fastest_pace,
    (
      select round(max(verses_per_hour)::numeric, 1)
      from sessions
      where duration_minutes >= 5
        and verses is not null
        and verses >= 3
        and verses_per_hour is not null
    ) as fastest_verses_per_hour,
    coalesce((select max(pages) from weeks), 0)::int as max_pages_week,
    coalesce((select round(max(verses)::numeric, 1) from weeks), 0) as max_verses_week,
    coalesce((select max(len) from streak_lengths), 0)::int as longest_streak_days;
$$;

grant execute on function public.get_user_stats(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_daily_pages(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_weekly_pages(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.get_personal_records(uuid) to authenticated;

-- Lifetime stats get total_verses too, so the profile header lifetime stat
-- can respect the unit toggle.
drop function if exists public.get_user_lifetime_stats(uuid, text);

create or replace function public.get_user_lifetime_stats(
  p_user_id uuid,
  p_tz text default 'UTC'
)
returns table (
  total_pages int,
  total_verses numeric,
  total_sessions int,
  books_finished int,
  current_streak int,
  avg_weekly_pages int,
  avg_weekly_verses numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz text := coalesce(nullif(p_tz, ''), 'UTC');
  today_local date := (now() at time zone tz)::date;
  session_date date;
  streak int := 0;
  cursor_date date := today_local;
  week_count int;
  total_p int;
  total_v numeric;
begin
  select coalesce(sum(pages_read), 0)::int,
         coalesce(round(sum(verses)::numeric, 1), 0),
         count(*)::int
    into total_pages, total_verses, total_sessions
    from public.reading_sessions
   where user_id = p_user_id
     and coalesce(is_imported, false) = false;

  select count(*)::int
    into books_finished
    from public.user_books
   where user_id = p_user_id and status = 'finished';

  for session_date in
    select distinct (created_at at time zone tz)::date as d
      from public.reading_sessions
     where user_id = p_user_id
       and coalesce(is_imported, false) = false
     order by d desc
  loop
    if streak = 0 then
      if session_date = today_local or session_date = today_local - 1 then
        streak := 1;
        cursor_date := session_date - 1;
      else
        exit;
      end if;
    else
      if session_date = cursor_date then
        streak := streak + 1;
        cursor_date := session_date - 1;
      else
        exit;
      end if;
    end if;
  end loop;
  current_streak := streak;

  select count(distinct date_trunc('week', created_at at time zone tz))::int,
         coalesce(sum(pages_read), 0)::int,
         coalesce(sum(verses), 0)
    into week_count, total_p, total_v
    from public.reading_sessions
   where user_id = p_user_id
     and coalesce(is_imported, false) = false;
  avg_weekly_pages := case when week_count > 0 then (total_p / week_count) else 0 end;
  avg_weekly_verses := case when week_count > 0 then round((total_v / week_count)::numeric, 1) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid, text) to authenticated;
