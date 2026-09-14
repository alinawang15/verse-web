-- Fixes shipped 2026-04-24:
--   1. pg_trgm GIN indexes on users(username, display_name) so the
--      "Find readers" search (ilike %q%) stops doing a full scan.
--   2. Timezone-aware lifetime stats so users' streaks reflect local days
--      (previously bucketed everything as UTC, skewing PT users by a day).
--   3. Personal records: exclude audiobook sessions from the "longest
--      session" record, and stop filtering "fastest pace" to >=30min
--      sessions (which excluded the actual fastest bursts).

-- ========== (1) pg_trgm indexes ==========
create extension if not exists pg_trgm;

create index if not exists users_username_trgm_idx
  on public.users using gin (username gin_trgm_ops);

create index if not exists users_display_name_trgm_idx
  on public.users using gin (display_name gin_trgm_ops);

-- ========== (2) Timezone-aware lifetime stats ==========
drop function if exists public.get_user_lifetime_stats(uuid);

create or replace function public.get_user_lifetime_stats(
  p_user_id uuid,
  p_tz text default 'UTC'
)
returns table (
  total_pages int,
  total_sessions int,
  books_finished int,
  current_streak int,
  avg_weekly_pages int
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
  total int;
begin
  select coalesce(sum(pages_read), 0)::int,
         count(*)::int
    into total_pages, total_sessions
    from public.reading_sessions
   where user_id = p_user_id;

  select count(*)::int
    into books_finished
    from public.user_books
   where user_id = p_user_id and status = 'finished';

  -- Current streak: walk distinct local-date sessions backwards from today,
  -- requiring strict consecutive days. Allow "yesterday" as the first step
  -- so a user who hasn't read yet today still sees yesterday's streak.
  for session_date in
    select distinct (created_at at time zone tz)::date as d
      from public.reading_sessions
     where user_id = p_user_id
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

  -- Avg weekly pages over active weeks (skip dry weeks so the number
  -- stays meaningful for new users).
  select count(distinct date_trunc('week', created_at at time zone tz))::int,
         coalesce(sum(pages_read), 0)::int
    into week_count, total
    from public.reading_sessions
   where user_id = p_user_id;
  avg_weekly_pages := case when week_count > 0 then (total / week_count) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid, text) to authenticated;

-- ========== (3a) Composite index for book-detail session list ==========
-- "All my sessions for this book, newest first" — covers both filters + the sort.
create index if not exists reading_sessions_user_book_created_idx
  on public.reading_sessions (user_id, book_id, created_at desc);

-- ========== (3b) Public profile feed RPC ==========
-- Direct PostgREST embed queries on reading_sessions were occasionally
-- returning empty rows for embedded books/users when RLS + relationship
-- detection collided; swap to an explicit RPC with the same shape as
-- get_activity_feed so other users see a profile's activity reliably.
create or replace function public.get_user_profile_feed(
  p_profile_id uuid,
  p_viewer_id uuid,
  p_limit int default 50
) returns table (
  session_id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  book_id uuid,
  book_title text,
  book_author text,
  book_cover_url text,
  book_total_pages int,
  start_page int,
  end_page int,
  pages_read int,
  duration_minutes int,
  listening_minutes int,
  pages_per_hour numeric,
  format text,
  note text,
  rating int,
  is_live boolean,
  props_count int,
  comments_count int,
  created_at timestamptz,
  is_completion boolean,
  current_user_has_propped boolean
)
language sql
security invoker
stable
as $$
  select
    rs.id as session_id,
    rs.user_id,
    u.username,
    u.display_name,
    u.avatar_url,
    bk.id as book_id,
    bk.title as book_title,
    bk.author as book_author,
    bk.cover_url as book_cover_url,
    bk.total_pages as book_total_pages,
    rs.start_page,
    rs.end_page,
    rs.pages_read,
    rs.duration_minutes,
    rs.listening_minutes,
    rs.pages_per_hour,
    rs.format,
    rs.note,
    rs.rating,
    rs.is_live,
    rs.props_count,
    rs.comments_count,
    rs.created_at,
    (bk.total_pages is not null and rs.end_page is not null and rs.end_page >= bk.total_pages) as is_completion,
    exists (
      select 1 from public.props p
      where p.session_id = rs.id and p.user_id = p_viewer_id
    ) as current_user_has_propped
  from public.reading_sessions rs
  join public.users u on u.id = rs.user_id
  join public.books bk on bk.id = rs.book_id
  where rs.user_id = p_profile_id
  order by rs.created_at desc
  limit p_limit;
$$;

grant execute on function public.get_user_profile_feed(uuid, uuid, int) to authenticated;

-- ========== (4) Personal records: audiobook filter + pace threshold ==========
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
    -- Exclude audiobooks: minutes-listened doesn't compare to reading time.
    coalesce(
      (select max(duration_minutes)
         from sessions
        where format is distinct from 'audiobook'),
      0
    )::int as longest_duration_min,
    -- Fastest pace: require at least ~5 minutes and 3 pages so we don't
    -- reward a 30-second "I flipped a page" burst with an absurd record,
    -- but don't force the 30-minute floor that was hiding real bests.
    (
      select max(pages_per_hour)
      from sessions
      where duration_minutes >= 5
        and pages_read >= 3
        and format is distinct from 'audiobook'
        and pages_per_hour is not null
    ) as fastest_pace,
    coalesce((select max(pages) from weeks), 0)::int as max_pages_week,
    coalesce((select max(len) from streak_lengths), 0)::int as longest_streak_days;
$$;
