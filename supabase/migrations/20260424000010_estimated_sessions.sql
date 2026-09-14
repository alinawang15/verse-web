-- Quick Log mode: sessions the user never timed but logged after the fact.
-- The end page is estimated from their reading pace rather than directly
-- observed, so we mark it so the feed/detail UI can surface a subtle ~indicator
-- without making estimated rows look second-class.
--
-- `false` default means every existing row is "precisely tracked" — the
-- `not null` default + explicit `update` both land the same value, but the
-- update makes backfill intent explicit for anyone auditing the migration.

alter table public.reading_sessions
  add column if not exists is_estimated boolean not null default false;

update public.reading_sessions
  set is_estimated = false
  where is_estimated is null;

-- Re-create the activity feed RPC with `is_estimated` appended to the return
-- shape. PostgREST return types are frozen at creation, so adding a column
-- requires a `drop` + re-create (add/replace can't change the return type).

drop function if exists public.get_activity_feed(uuid, timestamptz, int);

create or replace function public.get_activity_feed(
  p_user_id uuid,
  p_before timestamptz default null,
  p_limit int default 20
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
  is_estimated boolean,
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
  with followed as (
    select following_id as uid from public.follows where follower_id = p_user_id
    union
    select p_user_id
  ),
  base as (
    select rs.*
    from public.reading_sessions rs
    join followed f on f.uid = rs.user_id
    where (p_before is null or rs.created_at < p_before)
    order by rs.created_at desc
    limit p_limit
  )
  select
    b.id as session_id,
    b.user_id,
    u.username,
    u.display_name,
    u.avatar_url,
    bk.id as book_id,
    bk.title as book_title,
    bk.author as book_author,
    bk.cover_url as book_cover_url,
    bk.total_pages as book_total_pages,
    b.start_page,
    b.end_page,
    b.pages_read,
    b.duration_minutes,
    b.listening_minutes,
    b.pages_per_hour,
    b.format,
    b.note,
    b.rating,
    b.is_live,
    b.is_estimated,
    b.props_count,
    b.comments_count,
    b.created_at,
    (bk.total_pages is not null and b.end_page is not null and b.end_page >= bk.total_pages) as is_completion,
    exists (
      select 1 from public.props p
      where p.session_id = b.id and p.user_id = p_user_id
    ) as current_user_has_propped
  from base b
  join public.users u on u.id = b.user_id
  join public.books bk on bk.id = b.book_id
  order by b.created_at desc;
$$;

grant execute on function public.get_activity_feed(uuid, timestamptz, int) to authenticated;

drop function if exists public.get_user_profile_feed(uuid, uuid, int);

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
  is_estimated boolean,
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
    rs.is_estimated,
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
