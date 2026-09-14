-- Unified feed_events model.
--
-- Prior to this migration the activity feed queried reading_sessions directly
-- and props/comments keyed off session_id. That shape can't express
-- "book_started" or "streak_milestone" events because they have no session.
--
-- This migration:
--   1. Creates feed_events as the single, polymorphic event log.
--   2. Backfills historical reading_sessions and finished books.
--   3. Migrates props + comments from session_id to feed_event_id so all event
--      kinds are proppable/commentable with the same tables.
--   4. Adds emit triggers for session / book_started / book_finished.
--   5. Extends award_streak_badges to emit streak_milestone events.
--   6. Replaces get_activity_feed to read from feed_events.

-- ========== (1) feed_events ==========
create table if not exists public.feed_events (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'session', 'book_started', 'book_finished', 'streak_milestone'
  )),
  -- Polymorphic references — only the relevant one is non-null per event type.
  session_id uuid references public.reading_sessions(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  -- Everything the card needs to render, captured at emit time so the feed
  -- query doesn't have to re-join books/user_books.
  metadata jsonb not null default '{}',
  -- Denorm counters kept in sync by on_prop_change / on_comment_change.
  props_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists feed_events_user_created_idx
  on public.feed_events (user_id, created_at desc);
create index if not exists feed_events_created_idx
  on public.feed_events (created_at desc);
-- Dedup lookup: "is there a recent book_started for this user+book?"
create index if not exists feed_events_started_dedup_idx
  on public.feed_events (user_id, book_id, created_at desc)
  where event_type = 'book_started';
-- Streak milestone uniqueness check
create index if not exists feed_events_streak_milestone_idx
  on public.feed_events (user_id, ((metadata->>'streak_days')))
  where event_type = 'streak_milestone';

alter table public.feed_events enable row level security;

drop policy if exists "feed_events readable to follower or self" on public.feed_events;
create policy "feed_events readable to follower or self"
  on public.feed_events for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = feed_events.user_id
    )
  );
-- No insert/update/delete policies — writes happen only via SECURITY DEFINER
-- triggers. Cascades from reading_sessions/users handle cleanup.

-- ========== (2) Backfill ==========
-- Sessions → feed_events. Carries over the props/comments counters so the
-- migration doesn't zero out popular past sessions.
insert into public.feed_events (
  user_id, event_type, session_id, book_id, metadata,
  props_count, comments_count, created_at
)
select
  rs.user_id,
  'session',
  rs.id,
  rs.book_id,
  jsonb_build_object(
    'pages_read',        rs.pages_read,
    'duration_minutes',  rs.duration_minutes,
    'listening_minutes', rs.listening_minutes,
    'pages_per_hour',    rs.pages_per_hour,
    'start_page',        rs.start_page,
    'end_page',          rs.end_page,
    'format',            rs.format,
    'note',              rs.note,
    'rating',            rs.rating,
    'is_live',           rs.is_live,
    'is_estimated',      coalesce(rs.is_estimated, false),
    'book_title',        bk.title,
    'book_author',       bk.author,
    'book_cover_url',    bk.cover_url,
    'book_total_pages',  bk.total_pages,
    'book_progress_pct', case
      when bk.total_pages is not null and bk.total_pages > 0 and rs.end_page is not null
      then round((rs.end_page::numeric / bk.total_pages) * 100)::int
      else null end,
    'is_completion', (
      bk.total_pages is not null
      and rs.end_page is not null
      and rs.end_page >= bk.total_pages
    )
  ),
  coalesce(rs.props_count, 0),
  coalesce(rs.comments_count, 0),
  rs.created_at
from public.reading_sessions rs
join public.books bk on bk.id = rs.book_id
where not exists (
  select 1 from public.feed_events fe
  where fe.event_type = 'session' and fe.session_id = rs.id
);

-- Finished books → feed_events. Historical book_started events are NOT
-- backfilled (would flood feeds with ancient "started" cards). New starts
-- emit going forward.
insert into public.feed_events (user_id, event_type, book_id, metadata, created_at)
select
  ub.user_id,
  'book_finished',
  ub.book_id,
  jsonb_build_object(
    'book_title',         bk.title,
    'book_author',        bk.author,
    'book_cover_url',     bk.cover_url,
    'total_pages',        bk.total_pages,
    'total_time_minutes', ub.total_time_minutes,
    'average_pace',       ub.average_pace
  ),
  coalesce(ub.finished_at, ub.created_at)
from public.user_books ub
join public.books bk on bk.id = ub.book_id
where ub.status = 'finished'
  and not exists (
    select 1 from public.feed_events fe
    where fe.event_type = 'book_finished'
      and fe.user_id = ub.user_id
      and fe.book_id = ub.book_id
  );

-- ========== (3) Props / comments FK migration ==========
alter table public.props
  add column if not exists feed_event_id uuid references public.feed_events(id) on delete cascade;
alter table public.comments
  add column if not exists feed_event_id uuid references public.feed_events(id) on delete cascade;

-- Guarded on the legacy session_id column so this file is safe to re-run
-- after the column has already been dropped (Supabase's SQL editor commits
-- statement-by-statement, so a re-run must tolerate the post-cutover shape).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'props' and column_name = 'session_id'
  ) then
    update public.props p
      set feed_event_id = fe.id
      from public.feed_events fe
      where p.feed_event_id is null
        and fe.event_type = 'session'
        and fe.session_id = p.session_id;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'comments' and column_name = 'session_id'
  ) then
    update public.comments c
      set feed_event_id = fe.id
      from public.feed_events fe
      where c.feed_event_id is null
        and fe.event_type = 'session'
        and fe.session_id = c.session_id;
  end if;
end $$;

-- Drop any rows that couldn't be mapped (shouldn't happen — backfill above
-- covers every session — but guard against orphaned counters).
delete from public.props where feed_event_id is null;
delete from public.comments where feed_event_id is null;

-- Swap the primary key and drop the old session_id column.
alter table public.props drop constraint if exists props_pkey;
alter table public.props drop column if exists session_id;
alter table public.props alter column feed_event_id set not null;
alter table public.props add constraint props_pkey primary key (user_id, feed_event_id);

alter table public.comments drop column if exists session_id;
alter table public.comments alter column feed_event_id set not null;

create index if not exists comments_feed_event_created_idx
  on public.comments (feed_event_id, created_at);
create index if not exists props_feed_event_idx
  on public.props (feed_event_id);

-- ========== (4) Prop/comment change triggers now write to feed_events ==========
create or replace function public.on_prop_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_owner uuid;
  target_book uuid;
  target_session uuid;
begin
  if tg_op = 'INSERT' then
    update public.feed_events
      set props_count = props_count + 1
      where id = new.feed_event_id
      returning user_id, book_id, session_id into target_owner, target_book, target_session;

    if target_owner is not null and target_owner <> new.user_id then
      insert into public.notifications (user_id, type, actor_id, session_id, book_id)
      values (target_owner, 'props_received', new.user_id, target_session, target_book);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.feed_events
      set props_count = greatest(0, props_count - 1)
      where id = old.feed_event_id;
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_owner uuid;
  target_book uuid;
  target_session uuid;
begin
  if tg_op = 'INSERT' then
    update public.feed_events
      set comments_count = comments_count + 1
      where id = new.feed_event_id
      returning user_id, book_id, session_id into target_owner, target_book, target_session;

    if target_owner is not null and target_owner <> new.user_id then
      insert into public.notifications (user_id, type, actor_id, session_id, book_id)
      values (target_owner, 'new_comment', new.user_id, target_session, target_book);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.feed_events
      set comments_count = greatest(0, comments_count - 1)
      where id = old.feed_event_id;
    return old;
  end if;
  return null;
end;
$$;

-- ========== (5) Emit feed_events from activity ==========

-- (5a) session event — also dedupes book_started emitted within 5 min.
create or replace function public.emit_session_feed_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bk public.books%rowtype;
  progress_pct int;
begin
  select * into bk from public.books where id = new.book_id;

  if bk.total_pages is not null and bk.total_pages > 0 and new.end_page is not null then
    progress_pct := round((new.end_page::numeric / bk.total_pages) * 100)::int;
  end if;

  -- Dedup: "started reading" + "first session" in the same sitting reads as
  -- two redundant cards. Drop the start; the session is more informative.
  delete from public.feed_events
    where event_type = 'book_started'
      and user_id = new.user_id
      and book_id = new.book_id
      and created_at > now() - interval '5 minutes';

  insert into public.feed_events (
    user_id, event_type, session_id, book_id, metadata, created_at
  )
  values (
    new.user_id,
    'session',
    new.id,
    new.book_id,
    jsonb_build_object(
      'pages_read',        new.pages_read,
      'duration_minutes',  new.duration_minutes,
      'listening_minutes', new.listening_minutes,
      'pages_per_hour',    new.pages_per_hour,
      'start_page',        new.start_page,
      'end_page',          new.end_page,
      'format',            new.format,
      'note',              new.note,
      'rating',            new.rating,
      'is_live',           new.is_live,
      'is_estimated',      coalesce(new.is_estimated, false),
      'book_title',        bk.title,
      'book_author',       bk.author,
      'book_cover_url',    bk.cover_url,
      'book_total_pages',  bk.total_pages,
      'book_progress_pct', progress_pct,
      'is_completion', (
        bk.total_pages is not null
        and new.end_page is not null
        and new.end_page >= bk.total_pages
      )
    ),
    new.created_at
  );

  return new;
end;
$$;

drop trigger if exists session_feed_event_trigger on public.reading_sessions;
create trigger session_feed_event_trigger
  after insert on public.reading_sessions
  for each row execute function public.emit_session_feed_event();

-- (5b) book_started event on user_books insert or status → 'reading'
create or replace function public.emit_book_started_feed_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bk public.books%rowtype;
begin
  if new.status <> 'reading' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'reading' then
    return new; -- already reading; don't re-emit on unrelated updates
  end if;

  select * into bk from public.books where id = new.book_id;

  insert into public.feed_events (user_id, event_type, book_id, metadata)
  values (
    new.user_id,
    'book_started',
    new.book_id,
    jsonb_build_object(
      'book_title',       bk.title,
      'book_author',      bk.author,
      'book_cover_url',   bk.cover_url,
      'book_total_pages', bk.total_pages
    )
  );
  return new;
end;
$$;

drop trigger if exists book_started_feed_event_trigger on public.user_books;
create trigger book_started_feed_event_trigger
  after insert or update of status on public.user_books
  for each row execute function public.emit_book_started_feed_event();

-- (5c) book_finished — extend the existing notification trigger to also emit
-- a feed_event. Replaces the prior on_book_finished definition from
-- 20260424000005_social.sql; follower notification behavior is preserved.
create or replace function public.on_book_finished()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bk public.books%rowtype;
begin
  if new.status = 'finished' and (old.status is distinct from new.status) then
    select * into bk from public.books where id = new.book_id;

    insert into public.feed_events (user_id, event_type, book_id, metadata)
    values (
      new.user_id,
      'book_finished',
      new.book_id,
      jsonb_build_object(
        'book_title',         bk.title,
        'book_author',        bk.author,
        'book_cover_url',     bk.cover_url,
        'total_pages',        bk.total_pages,
        'total_time_minutes', new.total_time_minutes,
        'average_pace',       new.average_pace
      )
    );

    insert into public.notifications (user_id, type, actor_id, book_id, data)
    select f.follower_id, 'book_finished', new.user_id, new.book_id,
           jsonb_build_object('finished_at', new.finished_at)
    from public.follows f
    where f.following_id = new.user_id;
  end if;
  return new;
end;
$$;

-- (5d) streak_milestone — piggyback on award_streak_badges, which already
-- fires on every streak-extending session.
create or replace function public.award_streak_badges(p_user_id uuid, p_streak int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  milestones int[] := array[7, 30, 100, 365];
  m int;
begin
  foreach m in array milestones loop
    if p_streak >= m then
      insert into public.user_badges (user_id, badge_type, badge_tier)
      values (p_user_id, 'streak_' || m, '1')
      on conflict do nothing;

      -- Emit a feed_event once per (user, milestone). Gated by uniqueness
      -- on metadata->>streak_days — cron reruns never double-post.
      if not exists (
        select 1 from public.feed_events
        where event_type = 'streak_milestone'
          and user_id = p_user_id
          and (metadata->>'streak_days')::int = m
      ) then
        insert into public.feed_events (user_id, event_type, metadata)
        values (p_user_id, 'streak_milestone', jsonb_build_object('streak_days', m));
      end if;
    end if;
  end loop;
end;
$$;

-- ========== (6) Replace get_activity_feed ==========
-- Earlier migrations declared this with several return shapes — drop both.
drop function if exists public.get_activity_feed(uuid, timestamptz, int);
drop function if exists public.get_activity_feed(uuid, int, int);

create or replace function public.get_activity_feed(
  p_user_id uuid,
  p_before timestamptz default null,
  p_limit int default 20
) returns table (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  event_type text,
  session_id uuid,
  book_id uuid,
  metadata jsonb,
  props_count int,
  comments_count int,
  created_at timestamptz,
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
  )
  select
    fe.id,
    fe.user_id,
    u.username,
    u.display_name,
    u.avatar_url,
    fe.event_type,
    fe.session_id,
    fe.book_id,
    fe.metadata,
    fe.props_count,
    fe.comments_count,
    fe.created_at,
    exists (
      select 1 from public.props p
      where p.feed_event_id = fe.id and p.user_id = p_user_id
    ) as current_user_has_propped
  from public.feed_events fe
  join followed f on f.uid = fe.user_id
  join public.users u on u.id = fe.user_id
  where (p_before is null or fe.created_at < p_before)
  order by fe.created_at desc
  limit p_limit;
$$;

grant execute on function public.get_activity_feed(uuid, timestamptz, int) to authenticated;

-- Profile feed — same shape as get_activity_feed, scoped to one user's events.
drop function if exists public.get_user_profile_feed(uuid, uuid, int);

create or replace function public.get_user_profile_feed(
  p_profile_id uuid,
  p_viewer_id uuid,
  p_limit int default 50
) returns table (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  event_type text,
  session_id uuid,
  book_id uuid,
  metadata jsonb,
  props_count int,
  comments_count int,
  created_at timestamptz,
  current_user_has_propped boolean
)
language sql
security invoker
stable
as $$
  select
    fe.id,
    fe.user_id,
    u.username,
    u.display_name,
    u.avatar_url,
    fe.event_type,
    fe.session_id,
    fe.book_id,
    fe.metadata,
    fe.props_count,
    fe.comments_count,
    fe.created_at,
    exists (
      select 1 from public.props p
      where p.feed_event_id = fe.id and p.user_id = p_viewer_id
    ) as current_user_has_propped
  from public.feed_events fe
  join public.users u on u.id = fe.user_id
  where fe.user_id = p_profile_id
  order by fe.created_at desc
  limit p_limit;
$$;

grant execute on function public.get_user_profile_feed(uuid, uuid, int) to authenticated;
