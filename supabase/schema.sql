-- Verse — combined schema (all migrations concatenated in order).
-- Paste this whole file into the Supabase SQL Editor and Run it ONCE.
-- Idempotent: safe to re-run (policies are dropped-if-exists first, and
-- the legacy props/comments session_id cutover is column-guarded).
-- Generated 2026-09-14 from supabase/migrations/*.sql


-- ============================================================
-- 20260424000000_initial_schema.sql
-- ============================================================
-- PagePace initial schema
-- Run in order via Supabase CLI: `supabase db push`
-- or paste into the SQL editor at https://app.supabase.com/project/_/sql

-- ========== Extensions ==========
create extension if not exists "uuid-ossp";

-- ========== Users ==========
-- users.id mirrors auth.users.id so client inserts reference the authenticated user.
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now()
);

-- ========== Books (shared catalog) ==========
create table if not exists public.books (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  author text not null,
  total_pages int,
  cover_url text,
  isbn text,
  genres text[] default '{}',
  open_library_key text,
  created_at timestamptz not null default now()
);

create index if not exists books_title_idx on public.books (title);
create index if not exists books_isbn_idx on public.books (isbn);
create index if not exists books_open_library_key_idx on public.books (open_library_key);

-- ========== User's book shelf ==========
create table if not exists public.user_books (
  user_id uuid not null references public.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  status text not null check (status in ('reading','finished','want_to_read','abandoned')),
  current_page int not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  total_time_minutes int not null default 0,
  average_pace numeric,
  created_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

-- ========== Reading sessions (core activity) ==========
create table if not exists public.reading_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  start_page int,
  end_page int,
  pages_read int generated always as (
    case when start_page is not null and end_page is not null
      then end_page - start_page else null end
  ) stored,
  duration_minutes int not null,
  listening_minutes int,
  pages_per_hour numeric generated always as (
    case when duration_minutes > 0 and start_page is not null and end_page is not null
      then (end_page - start_page)::numeric / (duration_minutes / 60.0)
      else null end
  ) stored,
  format text check (format in ('paperback','hardcover','kindle','audiobook','pdf')),
  note text,
  rating int check (rating between 1 and 5),
  is_live boolean not null default false,
  client_id text unique, -- idempotency key for offline sync
  created_at timestamptz not null default now()
);

-- ========== Social: follows ==========
create table if not exists public.follows (
  follower_id uuid not null references public.users(id) on delete cascade,
  following_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ========== Social: props ==========
create table if not exists public.props (
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, session_id)
);

-- ========== Social: comments ==========
create table if not exists public.comments (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  body text not null,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ========== Challenges ==========
create table if not exists public.challenges (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  description text,
  type text not null check (type in ('pages_total','books_completed','streak_days','pace_target','genre_variety')),
  target_value int not null,
  start_date timestamptz not null,
  end_date timestamptz not null,
  creator_id uuid references public.users(id) on delete set null,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.challenge_participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  current_progress int not null default 0,
  completed boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

-- ========== Badges ==========
create table if not exists public.user_badges (
  user_id uuid not null references public.users(id) on delete cascade,
  badge_type text not null,
  badge_tier text,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_type, badge_tier)
);


-- ============================================================
-- 20260424000001_indexes.sql
-- ============================================================
-- Hot-path indexes

-- Feed and user timeline: "get my recent sessions" / "sessions by a friend"
create index if not exists reading_sessions_user_created_idx
  on public.reading_sessions (user_id, created_at desc);

-- Book leaderboards: "sessions for book X ranked by pace"
create index if not exists reading_sessions_book_idx
  on public.reading_sessions (book_id);

create index if not exists reading_sessions_book_pace_idx
  on public.reading_sessions (book_id, pages_per_hour desc)
  where pages_per_hour is not null;

-- Follows: "who do I follow" is hit on every feed load
create index if not exists follows_follower_idx on public.follows (follower_id);
create index if not exists follows_following_idx on public.follows (following_id);

-- Props / comments counts per session
create index if not exists props_session_idx on public.props (session_id);
create index if not exists comments_session_idx on public.comments (session_id, created_at);

-- Challenges
create index if not exists challenge_participants_user_idx
  on public.challenge_participants (user_id);


-- ============================================================
-- 20260424000002_rls.sql
-- ============================================================
-- Row Level Security
-- Rule of thumb: reads are public (social feed), writes are gated to the authenticated owner.

-- ========== users ==========
alter table public.users enable row level security;

drop policy if exists "users readable by anyone" on public.users;
create policy "users readable by anyone"
  on public.users for select using (true);

drop policy if exists "users insert own row" on public.users;
create policy "users insert own row"
  on public.users for insert with check (auth.uid() = id);

drop policy if exists "users update own row" on public.users;
create policy "users update own row"
  on public.users for update using (auth.uid() = id) with check (auth.uid() = id);

-- ========== books ==========
alter table public.books enable row level security;

drop policy if exists "books readable by anyone" on public.books;
create policy "books readable by anyone"
  on public.books for select using (true);

drop policy if exists "authenticated users can insert books" on public.books;
create policy "authenticated users can insert books"
  on public.books for insert to authenticated with check (true);

-- ========== user_books ==========
alter table public.user_books enable row level security;

drop policy if exists "user_books readable by anyone" on public.user_books;
create policy "user_books readable by anyone"
  on public.user_books for select using (true);

drop policy if exists "user_books write own" on public.user_books;
create policy "user_books write own"
  on public.user_books for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== reading_sessions ==========
alter table public.reading_sessions enable row level security;

drop policy if exists "sessions readable by anyone" on public.reading_sessions;
create policy "sessions readable by anyone"
  on public.reading_sessions for select using (true);

drop policy if exists "sessions write own" on public.reading_sessions;
create policy "sessions write own"
  on public.reading_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== follows ==========
alter table public.follows enable row level security;

drop policy if exists "follows readable by anyone" on public.follows;
create policy "follows readable by anyone"
  on public.follows for select using (true);

drop policy if exists "follows insert own" on public.follows;
create policy "follows insert own"
  on public.follows for insert with check (auth.uid() = follower_id);

drop policy if exists "follows delete own" on public.follows;
create policy "follows delete own"
  on public.follows for delete using (auth.uid() = follower_id);

-- ========== props ==========
alter table public.props enable row level security;

drop policy if exists "props readable by anyone" on public.props;
create policy "props readable by anyone"
  on public.props for select using (true);

drop policy if exists "props write own" on public.props;
create policy "props write own"
  on public.props for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== comments ==========
alter table public.comments enable row level security;

drop policy if exists "comments readable by anyone" on public.comments;
create policy "comments readable by anyone"
  on public.comments for select using (true);

drop policy if exists "comments write own" on public.comments;
create policy "comments write own"
  on public.comments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== challenges ==========
alter table public.challenges enable row level security;

drop policy if exists "public challenges readable" on public.challenges;
create policy "public challenges readable"
  on public.challenges for select
  using (is_public or creator_id = auth.uid());

drop policy if exists "challenges insert own" on public.challenges;
create policy "challenges insert own"
  on public.challenges for insert
  with check (auth.uid() = creator_id);

drop policy if exists "challenges update own" on public.challenges;
create policy "challenges update own"
  on public.challenges for update
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

-- ========== challenge_participants ==========
alter table public.challenge_participants enable row level security;

drop policy if exists "participants readable by anyone" on public.challenge_participants;
create policy "participants readable by anyone"
  on public.challenge_participants for select using (true);

drop policy if exists "participants write own" on public.challenge_participants;
create policy "participants write own"
  on public.challenge_participants for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== user_badges ==========
alter table public.user_badges enable row level security;

drop policy if exists "badges readable by anyone" on public.user_badges;
create policy "badges readable by anyone"
  on public.user_badges for select using (true);

drop policy if exists "badges insert own" on public.user_badges;
create policy "badges insert own"
  on public.user_badges for insert
  with check (auth.uid() = user_id);


-- ============================================================
-- 20260424000003_books_unique_olkey.sql
-- ============================================================
-- Dedupe books by Open Library key.
-- Partial unique index so multiple manual-entry books (null open_library_key) are allowed.
create unique index if not exists books_open_library_key_unique
  on public.books (open_library_key)
  where open_library_key is not null;


-- ============================================================
-- 20260424000004_stats_rpc.sql
-- ============================================================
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


-- ============================================================
-- 20260424000005_social.sql
-- ============================================================
-- Social layer: feed RPC + notifications + push tokens + session denorm counters.

-- ========== Denormalized counters on reading_sessions ==========
-- Cheaper than counting props/comments on every feed paint.
alter table public.reading_sessions
  add column if not exists props_count int not null default 0;
alter table public.reading_sessions
  add column if not exists comments_count int not null default 0;

-- ========== Notifications ==========
create table if not exists public.notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in ('book_finished', 'props_received', 'new_follower', 'new_comment')),
  actor_id uuid references public.users(id) on delete set null,
  session_id uuid references public.reading_sessions(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  data jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists "notifications readable by owner" on public.notifications;
create policy "notifications readable by owner"
  on public.notifications for select using (auth.uid() = user_id);

drop policy if exists "notifications update own (read state)" on public.notifications;
create policy "notifications update own (read state)"
  on public.notifications for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== Push tokens ==========
create table if not exists public.push_tokens (
  user_id uuid not null references public.users(id) on delete cascade,
  token text not null,
  platform text check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

alter table public.push_tokens enable row level security;

drop policy if exists "push_tokens select own" on public.push_tokens;
create policy "push_tokens select own"
  on public.push_tokens for select using (auth.uid() = user_id);

drop policy if exists "push_tokens write own" on public.push_tokens;
create policy "push_tokens write own"
  on public.push_tokens for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== Trigger: keep props_count in sync ==========
create or replace function public.on_prop_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_owner uuid;
  target_book uuid;
begin
  if tg_op = 'INSERT' then
    update public.reading_sessions
      set props_count = props_count + 1
      where id = new.session_id
      returning user_id, book_id into target_owner, target_book;

    -- Notify session owner (skip self-props).
    if target_owner is not null and target_owner <> new.user_id then
      insert into public.notifications (user_id, type, actor_id, session_id, book_id)
      values (target_owner, 'props_received', new.user_id, new.session_id, target_book);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.reading_sessions
      set props_count = greatest(0, props_count - 1)
      where id = old.session_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists props_change_trigger on public.props;
create trigger props_change_trigger
  after insert or delete on public.props
  for each row execute function public.on_prop_change();

-- ========== Trigger: keep comments_count in sync ==========
create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_owner uuid;
  target_book uuid;
begin
  if tg_op = 'INSERT' then
    update public.reading_sessions
      set comments_count = comments_count + 1
      where id = new.session_id
      returning user_id, book_id into target_owner, target_book;

    if target_owner is not null and target_owner <> new.user_id then
      insert into public.notifications (user_id, type, actor_id, session_id, book_id)
      values (target_owner, 'new_comment', new.user_id, new.session_id, target_book);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.reading_sessions
      set comments_count = greatest(0, comments_count - 1)
      where id = old.session_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists comments_change_trigger on public.comments;
create trigger comments_change_trigger
  after insert or delete on public.comments
  for each row execute function public.on_comment_change();

-- ========== Trigger: followers get notified when you finish a book ==========
create or replace function public.on_book_finished()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'finished' and (old.status is distinct from new.status) then
    insert into public.notifications (user_id, type, actor_id, book_id, data)
    select f.follower_id, 'book_finished', new.user_id, new.book_id,
           jsonb_build_object('finished_at', new.finished_at)
    from public.follows f
    where f.following_id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists book_finished_trigger on public.user_books;
create trigger book_finished_trigger
  after update on public.user_books
  for each row execute function public.on_book_finished();

-- ========== Trigger: notify on new follower ==========
create or replace function public.on_new_follower()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, type, actor_id)
  values (new.following_id, 'new_follower', new.follower_id);
  return new;
end;
$$;

drop trigger if exists new_follower_trigger on public.follows;
create trigger new_follower_trigger
  after insert on public.follows
  for each row execute function public.on_new_follower();

-- ========== RPC: activity feed (sessions from followed users + self) ==========
-- Cursor-paginated via `before_created_at`; callers pass the last row's created_at
-- to load the next page. Returns everything denormalized for fast rendering.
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
    b.props_count,
    b.comments_count,
    b.created_at,
    -- Completion card if the session brought the reader to the last page.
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

-- ========== RPC: follow counts for a profile ==========
create or replace function public.get_follow_counts(p_user_id uuid)
returns table (followers int, following int)
language sql
security invoker
stable
as $$
  select
    (select count(*)::int from public.follows where following_id = p_user_id) as followers,
    (select count(*)::int from public.follows where follower_id = p_user_id) as following;
$$;

grant execute on function public.get_follow_counts(uuid) to authenticated;

-- ========== Sanity indexes ==========
create index if not exists follows_follower_idx on public.follows (follower_id);
create index if not exists follows_following_idx on public.follows (following_id);
create index if not exists sessions_user_created_idx
  on public.reading_sessions (user_id, created_at desc);
create index if not exists comments_session_created_idx
  on public.comments (session_id, created_at);
create index if not exists users_username_idx on public.users (lower(username));


-- ============================================================
-- 20260424000006_notifications_delivered.sql
-- ============================================================
-- Track push delivery so the send-push Edge Function can claim unsent rows.
alter table public.notifications
  add column if not exists delivered_at timestamptz;

create index if not exists notifications_pending_idx
  on public.notifications (created_at)
  where delivered_at is null;


-- ============================================================
-- 20260424000007_profile_extras.sql
-- ============================================================
-- Profile extras for bio, weekly goal, and onboarding gate.
alter table public.users
  add column if not exists bio text,
  add column if not exists weekly_goal_pages int,
  add column if not exists onboarded_at timestamptz;

-- Lifetime stats rollup so the profile header doesn't have to scan sessions.
create or replace function public.get_user_lifetime_stats(p_user_id uuid)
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
  last_date date;
  streak int := 0;
  cursor_date date := current_date;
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

  -- Current streak: count back from today while each date has >=1 session.
  for last_date in
    select distinct (created_at at time zone 'UTC')::date as d
      from public.reading_sessions
     where user_id = p_user_id
     order by d desc
  loop
    if last_date = cursor_date or last_date = cursor_date - 1 then
      streak := streak + 1;
      cursor_date := last_date - 1;
    else
      exit;
    end if;
  end loop;
  current_streak := streak;

  -- Avg weekly pages over the weeks the user has actually read (ignore dry weeks).
  select count(distinct date_trunc('week', created_at))::int,
         coalesce(sum(pages_read), 0)::int
    into week_count, total
    from public.reading_sessions
   where user_id = p_user_id;
  avg_weekly_pages := case when week_count > 0 then (total / week_count) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid) to authenticated;

-- Followers/following list helpers (with profile join).
create or replace function public.get_followers(p_user_id uuid, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio
    from public.follows f
    join public.users u on u.id = f.follower_id
   where f.following_id = p_user_id
   order by f.created_at desc
   limit p_limit offset p_offset;
$$;

create or replace function public.get_following(p_user_id uuid, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio
    from public.follows f
    join public.users u on u.id = f.following_id
   where f.follower_id = p_user_id
   order by f.created_at desc
   limit p_limit offset p_offset;
$$;

grant execute on function public.get_followers(uuid, int, int) to authenticated;
grant execute on function public.get_following(uuid, int, int) to authenticated;

-- Suggested follows: most-active readers this month that viewer isn't following yet.
create or replace function public.get_suggested_follows(p_user_id uuid, p_limit int default 10)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  pages_this_month int
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio,
         coalesce(sum(s.pages_read), 0)::int as pages_this_month
    from public.users u
    left join public.reading_sessions s
           on s.user_id = u.id
          and s.created_at >= date_trunc('month', now())
   where u.id <> p_user_id
     and u.id not in (
       select following_id from public.follows where follower_id = p_user_id
     )
   group by u.id
   order by pages_this_month desc, u.created_at desc nulls last
   limit p_limit;
$$;

grant execute on function public.get_suggested_follows(uuid, int) to authenticated;

-- Leaderboard: friends (follows + self) ranked by pages in a window.
create or replace function public.get_leaderboard(
  p_user_id uuid,
  p_days int default 7,
  p_limit int default 50
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  pages int,
  sessions int,
  rank int
)
language sql
stable
security definer
set search_path = public
as $$
  with friend_ids as (
    select p_user_id as id
    union
    select following_id as id from public.follows where follower_id = p_user_id
  ),
  agg as (
    select u.id, u.username, u.display_name, u.avatar_url,
           coalesce(sum(s.pages_read), 0)::int as pages,
           coalesce(count(s.id), 0)::int as sessions
      from friend_ids f
      join public.users u on u.id = f.id
      left join public.reading_sessions s
             on s.user_id = u.id
            and s.created_at >= now() - (p_days || ' days')::interval
     group by u.id
  )
  select a.id, a.username, a.display_name, a.avatar_url,
         a.pages, a.sessions,
         (rank() over (order by a.pages desc))::int as rank
    from agg a
   order by pages desc, sessions desc
   limit p_limit;
$$;

grant execute on function public.get_leaderboard(uuid, int, int) to authenticated;


-- ============================================================
-- 20260424000008_stats_fixes.sql
-- ============================================================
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


-- ============================================================
-- 20260424000009_reading_pace.sql
-- ============================================================
-- Smart end-page pre-fill:
--   1. Track what we suggested vs. what the user saved, so we can tune the
--      estimate over time.
--   2. Surface each user's reading pace as an RPC so the client can pre-fill
--      the end page the moment the completion sheet opens.

alter table public.reading_sessions
  add column if not exists estimated_end_page int,
  add column if not exists user_adjusted boolean;

-- Pages-per-minute over the user's last 10 qualifying sessions.
--
-- Qualifying = `pages_read > 0` and `duration_minutes > 0` (we already have
-- `pages_read` as a generated column, but it's null for audiobook rows). New
-- users with < 3 sessions fall back to 0.75 pg/min (~45 pg/hr, roughly the
-- adult average).
--
-- Returns both the pace and the count of qualifying sessions so the client
-- can show a different label when we're falling back to the global default
-- ("average reading speed" vs "your reading pace") without a second round-trip.
create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes
    from public.reading_sessions
    where user_id = p_user_id
      and pages_read is not null
      and pages_read > 0
      and duration_minutes > 0
    order by created_at desc
    limit 10
  ),
  agg as (
    select
      count(*)::int as c,
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pace
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pace end as pace,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;


-- ============================================================
-- 20260424000010_estimated_sessions.sql
-- ============================================================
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


-- ============================================================
-- 20260424000011_streaks.sql
-- ============================================================
-- Reading streaks.
--
-- Definitions:
--   A streak = consecutive calendar days (in the user's local timezone) with
--   at least one reading_sessions row where duration_minutes >= 5. Missing a
--   day resets the count; a user gets one "streak freeze" per Mon–Sun that
--   automatically covers a single missed day.
--
-- Moving parts in this file:
--   1. users.timezone column (IANA name, e.g. 'America/New_York').
--   2. user_streaks table — the durable state machine.
--   3. update_streak() trigger on reading_sessions inserts.
--   4. award_streak_badges() — writes 7/30/100/365 tiers to user_badges.
--   5. Three cron jobs (requires pg_cron):
--        - streaks_nightly_sweep: consume freeze / reset for users who
--          missed a day but never came back to log a session.
--        - streaks_at_risk_check: 8pm-local "ends at midnight!" notif.
--        - streaks_weekly_freeze_reset: Monday 00:00 UTC, wipe freeze state.
--   6. notifications type check extended for streak push types.
--   7. get_user_lifetime_stats rebuilt to surface persistent streak fields.
--   8. Backfill: compute current_streak/longest_streak from existing
--      reading_sessions so the rollout doesn't zero out veterans.

-- ========== (1) users.timezone ==========
alter table public.users
  add column if not exists timezone text not null default 'UTC';

-- ========== (2) user_streaks ==========
create table if not exists public.user_streaks (
  user_id uuid primary key references public.users(id) on delete cascade,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date,
  streak_freeze_used_at date,
  updated_at timestamptz not null default now()
);

alter table public.user_streaks enable row level security;

drop policy if exists "user_streaks readable to anyone authenticated" on public.user_streaks;
drop policy if exists "user_streaks readable to anyone authenticated" on public.user_streaks;
create policy "user_streaks readable to anyone authenticated"
  on public.user_streaks for select
  using (auth.role() = 'authenticated');
-- No insert/update policy — writes happen via SECURITY DEFINER triggers only.

-- ========== (3) notifications: streak types ==========
alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'book_finished',
    'props_received',
    'new_follower',
    'new_comment',
    'streak_at_risk',
    'streak_frozen'
  ));

-- ========== (4) Badge awards ==========
create or replace function public.award_streak_badges(p_user_id uuid, p_streak int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_streak >= 7 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_7', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 30 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_30', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 100 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_100', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 365 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_365', '1')
    on conflict do nothing;
  end if;
end;
$$;

-- ========== (5) Trigger: update_streak on session insert ==========
create or replace function public.update_streak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tz text;
  today_local date;
  yesterday_local date;
  row public.user_streaks%rowtype;
  new_streak int;
  new_last date;
  new_freeze date;
  new_longest int;
begin
  -- Imported sessions are a synthetic backfill of someone's library — they
  -- carry no real reading time and must not feed the streak engine. Guard
  -- explicitly so the intent is clear (the duration floor below would also
  -- reject them today, but only because the importer happens to write
  -- duration_minutes = 0).
  if coalesce(new.is_imported, false) then
    return new;
  end if;

  -- 5-minute floor prevents 1-minute "fake" sessions from gaming the streak.
  if new.duration_minutes is null or new.duration_minutes < 5 then
    return new;
  end if;

  select timezone into tz from public.users where id = new.user_id;
  tz := coalesce(nullif(tz, ''), 'UTC');

  today_local := (new.created_at at time zone tz)::date;
  yesterday_local := today_local - 1;

  select * into row from public.user_streaks where user_id = new.user_id;

  if not found then
    insert into public.user_streaks (user_id, current_streak, longest_streak, last_active_date)
    values (new.user_id, 1, 1, today_local);
    perform public.award_streak_badges(new.user_id, 1);
    return new;
  end if;

  new_freeze := row.streak_freeze_used_at;

  if row.last_active_date = today_local then
    -- Already counted today — multiple qualifying sessions in one day coalesce.
    return new;
  elsif row.last_active_date = yesterday_local then
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at = yesterday_local then
    -- Nightly cron already consumed the freeze to cover yesterday; today
    -- extends the streak.
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at is null then
    -- Came back a day late and nightly hasn't run yet — retroactively spend
    -- the freeze so the user isn't penalized.
    new_streak := row.current_streak + 1;
    new_last := today_local;
    new_freeze := yesterday_local;
  else
    -- Gap too wide or freeze already spent — fresh streak of 1.
    new_streak := 1;
    new_last := today_local;
  end if;

  new_longest := greatest(row.longest_streak, new_streak);

  update public.user_streaks
    set current_streak = new_streak,
        longest_streak = new_longest,
        last_active_date = new_last,
        streak_freeze_used_at = new_freeze,
        updated_at = now()
    where user_id = new.user_id;

  perform public.award_streak_badges(new.user_id, new_streak);

  return new;
end;
$$;

drop trigger if exists reading_session_streak_trigger on public.reading_sessions;
create trigger reading_session_streak_trigger
  after insert on public.reading_sessions
  for each row execute function public.update_streak();

-- ========== (6) Nightly sweep (runs hourly, filters to 2am local) ==========
-- Handles users who miss a day and never log a session — the trigger can't
-- cover that case because it only runs on session inserts.
create or replace function public.streaks_nightly_sweep()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  today_local date;
  yesterday_local date;
begin
  for r in
    select us.user_id, us.current_streak, us.last_active_date,
           us.streak_freeze_used_at, coalesce(u.timezone, 'UTC') as tz
    from public.user_streaks us
    join public.users u on u.id = us.user_id
    where us.current_streak > 0
      and extract(hour from (now() at time zone coalesce(u.timezone, 'UTC'))) = 2
  loop
    today_local := (now() at time zone r.tz)::date;
    yesterday_local := today_local - 1;

    -- Logged yesterday or today — nothing to do.
    if r.last_active_date is null or r.last_active_date >= yesterday_local then
      continue;
    end if;

    if r.streak_freeze_used_at is null then
      update public.user_streaks
        set streak_freeze_used_at = yesterday_local,
            updated_at = now()
        where user_id = r.user_id;
      insert into public.notifications (user_id, type, data)
      values (r.user_id, 'streak_frozen',
              jsonb_build_object('current_streak', r.current_streak));
    else
      update public.user_streaks
        set current_streak = 0,
            last_active_date = null,
            updated_at = now()
        where user_id = r.user_id;
    end if;
  end loop;
end;
$$;

-- ========== (7) 8pm-local "streak at risk" ==========
create or replace function public.streaks_at_risk_check()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  today_local date;
begin
  for r in
    select us.user_id, us.current_streak, us.last_active_date,
           us.streak_freeze_used_at, coalesce(u.timezone, 'UTC') as tz
    from public.user_streaks us
    join public.users u on u.id = us.user_id
    where us.current_streak >= 2
      -- Freeze already used this week; streak will reset if they miss today.
      and us.streak_freeze_used_at is not null
      and extract(hour from (now() at time zone coalesce(u.timezone, 'UTC'))) = 20
  loop
    today_local := (now() at time zone r.tz)::date;
    if r.last_active_date is null or r.last_active_date < today_local then
      -- Skip if we already notified for today (dedupe on same-day type+user).
      if not exists (
        select 1 from public.notifications n
        where n.user_id = r.user_id
          and n.type = 'streak_at_risk'
          and (n.created_at at time zone r.tz)::date = today_local
      ) then
        insert into public.notifications (user_id, type, data)
        values (r.user_id, 'streak_at_risk',
                jsonb_build_object('current_streak', r.current_streak));
      end if;
    end if;
  end loop;
end;
$$;

-- ========== (8) Weekly freeze reset ==========
create or replace function public.streaks_weekly_freeze_reset()
returns void
language sql
security definer
set search_path = public
as $$
  update public.user_streaks
    set streak_freeze_used_at = null,
        updated_at = now()
    where streak_freeze_used_at is not null;
$$;

-- ========== (9) Cron wiring ==========
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;

    perform cron.unschedule(jobname)
      from cron.job
      where jobname in ('streaks-nightly-sweep', 'streaks-at-risk', 'streaks-weekly-reset');

    perform cron.schedule(
      'streaks-nightly-sweep',
      '0 * * * *',
      $cmd$select public.streaks_nightly_sweep()$cmd$
    );
    perform cron.schedule(
      'streaks-at-risk',
      '0 * * * *',
      $cmd$select public.streaks_at_risk_check()$cmd$
    );
    perform cron.schedule(
      'streaks-weekly-reset',
      '0 0 * * 1',
      $cmd$select public.streaks_weekly_freeze_reset()$cmd$
    );
  end if;
end
$$;

-- ========== (10) Rebuild get_user_lifetime_stats ==========
-- Adds longest_streak, freeze_available, and freeze_used_at to the return
-- shape. current_streak now comes from user_streaks (persistent) instead of
-- being recomputed on every profile load.
drop function if exists public.get_user_lifetime_stats(uuid);
drop function if exists public.get_user_lifetime_stats(uuid, text);

create or replace function public.get_user_lifetime_stats(
  p_user_id uuid,
  p_tz text default 'UTC'
)
returns table (
  total_pages int,
  total_sessions int,
  books_finished int,
  current_streak int,
  longest_streak int,
  freeze_available boolean,
  freeze_used_at date,
  avg_weekly_pages int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz text := coalesce(nullif(p_tz, ''), 'UTC');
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

  select coalesce(us.current_streak, 0),
         coalesce(us.longest_streak, 0),
         us.streak_freeze_used_at is null,
         us.streak_freeze_used_at
    into current_streak, longest_streak, freeze_available, freeze_used_at
    from public.user_streaks us
    where us.user_id = p_user_id;

  -- No user_streaks row yet — freeze is available by default.
  if current_streak is null then
    current_streak := 0;
    longest_streak := 0;
    freeze_available := true;
    freeze_used_at := null;
  end if;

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

-- ========== (11) Backfill from existing sessions ==========
-- Walk each user's qualifying distinct days; build per-user current_streak
-- (ending yesterday or today) and longest_streak. Timezone per user is
-- honored so PT users don't get shifted a day.
insert into public.user_streaks (user_id, current_streak, longest_streak, last_active_date)
with qualifying as (
  select rs.user_id,
         (rs.created_at at time zone coalesce(u.timezone, 'UTC'))::date as d
  from public.reading_sessions rs
  join public.users u on u.id = rs.user_id
  where rs.duration_minutes >= 5
  group by rs.user_id, d
),
numbered as (
  select user_id, d,
         row_number() over (partition by user_id order by d) as rn
  from qualifying
),
grouped as (
  select user_id, d, d - (rn::int) as grp
  from numbered
),
runs as (
  select user_id, grp,
         count(*)::int as len,
         min(d) as start_d,
         max(d) as end_d
  from grouped
  group by user_id, grp
),
per_user as (
  select r.user_id,
         max(r.len) as longest_streak,
         max(r.end_d) as last_d,
         -- Length of the most-recent run (the one ending on last_d).
         (
           select len from runs r2
           where r2.user_id = r.user_id
           order by end_d desc limit 1
         ) as last_run_len
  from runs r
  group by r.user_id
)
select pu.user_id,
       case
         when pu.last_d >= (now() at time zone coalesce(u.timezone, 'UTC'))::date - 1
              then pu.last_run_len
         else 0
       end as current_streak,
       pu.longest_streak,
       pu.last_d
from per_user pu
join public.users u on u.id = pu.user_id
on conflict (user_id) do nothing;


-- ============================================================
-- 20260424000012_feed_events.sql
-- ============================================================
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


-- ============================================================
-- 20260424000013_imported_sessions.sql
-- ============================================================
-- Goodreads (and other) historical imports create synthetic reading_sessions so
-- the user's heatmap and "books read" stats have something to show. These are
-- NOT real reading activity, so they must be excluded from anything that looks
-- at pace, streaks, or pages/hour.

alter table public.reading_sessions
  add column if not exists is_imported boolean not null default false;

create index if not exists reading_sessions_user_not_imported_idx
  on public.reading_sessions (user_id, created_at desc)
  where is_imported = false;

-- Re-declare pace RPC to exclude imported sessions. An imported session has
-- `duration_minutes = 0`, which the existing filter already rejects, but we
-- make it explicit so future imports that carry a non-zero duration (e.g.,
-- if a source logs reading time) don't contaminate the pace estimate.
create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes
    from public.reading_sessions
    where user_id = p_user_id
      and is_imported = false
      and pages_read is not null
      and pages_read > 0
      and duration_minutes > 0
    order by created_at desc
    limit 10
  ),
  agg as (
    select
      count(*)::int as c,
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pace
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pace end as pace,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;


-- ============================================================
-- 20260424000014_verses.sql
-- ============================================================
-- Verses: a 250-word standardized unit that neutralizes page-count variance
-- across editions (hardcover vs. paperback vs. large print vs. Kindle) and
-- across formats (physical pages vs. audiobook listening minutes).
--
-- Every book gets an estimated word count and a conversion factor
-- (words_per_physical_page). Every reading_session gets a `verses` value:
--   - For page-based reads: pages_read * (words_per_physical_page / 250)
--   - For audiobook sessions: (listening_minutes * 150) / 250
--     (150 wpm = industry-standard audiobook narration speed; puts a
--     30-minute listen at ~18 verses, roughly on par with 30-min reading.)
-- All competitive features (leaderboards, challenges, pace comparisons) use
-- verses. Raw pages are kept for personal-stats display and the smart-end-
-- page pre-fill.

-- ========== Book catalog ==========
alter table public.books
  add column if not exists estimated_word_count int,
  add column if not exists standardized_pages int,
  add column if not exists word_count_source text check (
    word_count_source in (
      'api_google',
      'api_openlibrary',
      'calculated_from_pages',
      'user_provided',
      'community_average'
    )
  ),
  add column if not exists words_per_physical_page numeric;

create index if not exists books_missing_word_count_idx
  on public.books (id)
  where estimated_word_count is null;

-- ========== Sessions ==========
alter table public.reading_sessions
  add column if not exists verses numeric,
  add column if not exists verses_per_hour numeric;

-- ========== User_books ==========
alter table public.user_books
  add column if not exists current_verse numeric not null default 0;

-- ========== Verse computation trigger ==========
--
-- Fires before insert/update of reading_sessions. Two paths:
--   1. Page-based sessions (pages_read > 0): verses derived from
--      words_per_physical_page, falling back to 250 wpp if unknown so the
--      math is never null.
--   2. Audiobook sessions (listening_minutes > 0, no pages_read): verses
--      derived from a 150 wpm narration assumption.
-- On INSERT of a non-imported session, roll the delta into
-- user_books.current_verse. Imports are tracked separately so the cumulative
-- counter matches real reading activity.
create or replace function public.compute_session_verses()
returns trigger
language plpgsql
as $$
declare
  wpp numeric;
begin
  if new.pages_read is not null and new.pages_read > 0 then
    select coalesce(words_per_physical_page, 250)
      into wpp
    from public.books
    where id = new.book_id;
    if wpp is null then wpp := 250; end if;

    new.verses := round(((new.pages_read::numeric * wpp) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  elsif new.listening_minutes is not null and new.listening_minutes > 0 then
    -- Audiobook: 150 words/minute narration baseline.
    new.verses := round(((new.listening_minutes::numeric * 150) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    elsif new.listening_minutes > 0 then
      -- No duration recorded but we have listening minutes; treat the listen
      -- duration as the session duration for pace purposes.
      new.verses_per_hour := round(
        (new.verses / (new.listening_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  else
    new.verses := null;
    new.verses_per_hour := null;
  end if;

  if tg_op = 'INSERT' and new.verses is not null and new.is_imported = false then
    update public.user_books
      set current_verse = coalesce(current_verse, 0) + new.verses
      where user_id = new.user_id and book_id = new.book_id;
  end if;

  return new;
end;
$$;

drop trigger if exists reading_sessions_compute_verses on public.reading_sessions;
create trigger reading_sessions_compute_verses
  before insert or update of pages_read, listening_minutes, duration_minutes, book_id
  on public.reading_sessions
  for each row
  execute function public.compute_session_verses();

-- ========== Recalc-on-book-update ==========
--
-- When a book's words_per_physical_page changes (typically because the word
-- count engine got better data), every session for that book has a stale
-- verses value. Recompute them inline and rebuild current_verse for anyone
-- who owns the book. This runs whenever the word-count enrichment writes a
-- new wpp; the NEW = OLD shortcut keeps the no-op UPDATE cheap.
create or replace function public.recalc_book_verses()
returns trigger
language plpgsql
as $$
begin
  if new.words_per_physical_page is null then return new; end if;
  if old.words_per_physical_page is not distinct from new.words_per_physical_page then
    return new;
  end if;

  update public.reading_sessions rs
  set
    verses = case
      when rs.pages_read is not null and rs.pages_read > 0 then
        round(((rs.pages_read::numeric * new.words_per_physical_page) / 250)::numeric, 1)
      when rs.listening_minutes is not null and rs.listening_minutes > 0 then
        round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
      else null
    end,
    verses_per_hour = case
      when rs.duration_minutes is not null and rs.duration_minutes > 0 then
        case
          when rs.pages_read is not null and rs.pages_read > 0 then
            round(
              (((rs.pages_read::numeric * new.words_per_physical_page) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          when rs.listening_minutes is not null and rs.listening_minutes > 0 then
            round(
              (((rs.listening_minutes::numeric * 150) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          else null
        end
      else null
    end
  where rs.book_id = new.id;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where book_id = new.id
      and verses is not null
      and is_imported = false
    group by user_id, book_id
  ) totals
  where ub.book_id = new.id
    and ub.user_id = totals.user_id;

  return new;
end;
$$;

drop trigger if exists books_recalc_verses on public.books;
create trigger books_recalc_verses
  after update of words_per_physical_page on public.books
  for each row
  execute function public.recalc_book_verses();

-- ========== Pace RPC with both units ==========
--
-- Smart end-page pre-fill uses raw_pages_per_minute (because the user is
-- entering physical page numbers). verses_per_minute is surfaced for display
-- and cross-user comparison where the unit needs to be edition- and format-
-- neutral.
drop function if exists public.get_user_reading_pace(uuid);

create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  raw_pages_per_minute float,
  verses_per_minute float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes, verses
    from public.reading_sessions
    where user_id = p_user_id
      and is_imported = false
      and pages_read is not null
      and pages_read > 0
      and duration_minutes > 0
    order by created_at desc
    limit 10
  ),
  agg as (
    select
      count(*)::int as c,
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pages,
      coalesce(avg(case when verses is not null
                        then verses::float / duration_minutes
                        else null end), 0.0) as avg_verses
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as pace,
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as raw_pages_per_minute,
    case when agg.c < 3 then 0.75::float else agg.avg_verses end as verses_per_minute,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;


-- ============================================================
-- 20260424000015_verses_backfill.sql
-- ============================================================
-- Backfill verses for all pre-existing reading_sessions. Handles both
-- page-based and audiobook sessions and rebuilds user_books.current_verse.
-- Safe to re-run after enrichment populates real words_per_physical_page
-- values (the recalc trigger also handles this path in real time going forward).

create or replace function public.backfill_session_verses()
returns int
language plpgsql
as $$
declare
  updated_count int := 0;
begin
  with recomputed as (
    update public.reading_sessions rs
    set
      verses = case
        when rs.pages_read is not null and rs.pages_read > 0 then
          round(
            (rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)::numeric,
            1
          )
        when rs.listening_minutes is not null and rs.listening_minutes > 0 then
          round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
        else null
      end,
      verses_per_hour = case
        when rs.duration_minutes is not null and rs.duration_minutes > 0 then
          case
            when rs.pages_read is not null and rs.pages_read > 0 then
              round(
                ((rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)
                  / (rs.duration_minutes / 60.0))::numeric,
                1
              )
            when rs.listening_minutes is not null and rs.listening_minutes > 0 then
              round(
                (((rs.listening_minutes::numeric * 150) / 250)
                  / (rs.duration_minutes / 60.0))::numeric,
                1
              )
            else null
          end
        else null
      end
    from public.books b
    where rs.book_id = b.id
    returning rs.id
  )
  select count(*) into updated_count from recomputed;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where verses is not null
      and is_imported = false
    group by user_id, book_id
  ) totals
  where ub.user_id = totals.user_id
    and ub.book_id = totals.book_id;

  return updated_count;
end;
$$;

grant execute on function public.backfill_session_verses() to authenticated;

-- Run once on migration apply. Safe to re-run later via rpc.
select public.backfill_session_verses();


-- ============================================================
-- 20260424000016_verses_feed.sql
-- ============================================================
-- Extend feed_events metadata with verses + verses_per_hour so session cards
-- can render the standardized unit without a second query. Session triggers
-- write verses before the feed-emit trigger runs, so `new.verses` is
-- available here.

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
  else
    progress_pct := null;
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
      'verses',            new.verses,
      'verses_per_hour',   new.verses_per_hour,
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

-- Leaderboard ranks by verses (edition-neutral unit). Pages are still
-- returned for any consumer that wants to show them. Imported sessions are
-- excluded — they'd give Goodreads migrators an unfair head-start.
drop function if exists public.get_leaderboard(uuid, int, int);

create or replace function public.get_leaderboard(
  p_user_id uuid,
  p_days int default 7,
  p_limit int default 50
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  pages int,
  verses numeric,
  sessions int,
  rank int
)
language sql
stable
security definer
set search_path = public
as $$
  with friend_ids as (
    select p_user_id as id
    union
    select following_id as id from public.follows where follower_id = p_user_id
  ),
  agg as (
    select u.id, u.username, u.display_name, u.avatar_url,
           coalesce(sum(s.pages_read), 0)::int as pages,
           coalesce(round(sum(s.verses)::numeric, 1), 0) as verses,
           coalesce(count(s.id), 0)::int as sessions
      from friend_ids f
      join public.users u on u.id = f.id
      left join public.reading_sessions s
             on s.user_id = u.id
            and s.created_at >= now() - (p_days || ' days')::interval
            and coalesce(s.is_imported, false) = false
     group by u.id
  )
  select a.id, a.username, a.display_name, a.avatar_url,
         a.pages, a.verses, a.sessions,
         (rank() over (order by a.verses desc, a.pages desc))::int as rank
    from agg a
   order by verses desc, pages desc, sessions desc
   limit p_limit;
$$;

grant execute on function public.get_leaderboard(uuid, int, int) to authenticated;

-- Backfill verses onto existing session feed_events (after the verses
-- backfill migration has populated reading_sessions.verses).
update public.feed_events fe
set metadata = fe.metadata
  || jsonb_build_object(
       'verses',          rs.verses,
       'verses_per_hour', rs.verses_per_hour
     )
from public.reading_sessions rs
where fe.event_type = 'session'
  and fe.session_id = rs.id
  and (fe.metadata->>'verses') is null
  and rs.verses is not null;


-- ============================================================
-- 20260424000017_verses_stats.sql
-- ============================================================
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


-- ============================================================
-- 20260424000018_verses_generated_col_fix.sql
-- ============================================================
-- Fix: `pages_read` is a GENERATED STORED column (start_page - end_page).
-- In Postgres, generated columns are computed AFTER all BEFORE triggers
-- have run, which means the BEFORE-INSERT trigger `compute_session_verses`
-- saw `new.pages_read = NULL` every time and skipped the verse computation.
-- Result: every page-based session inserted since migration 14 landed with
-- verses = NULL and verses_per_hour = NULL, which in turn broke the feed
-- session card (empty headline, no stat row) and zero'd out stats deltas.
--
-- The fix reads the raw start/end page inputs directly in the trigger body
-- so we don't depend on the generated column. Also recomputes the same
-- quantities in `recalc_book_verses` and `backfill_session_verses` so the
-- per-book recompute + manual backfill path also benefit.

create or replace function public.compute_session_verses()
returns trigger
language plpgsql
as $$
declare
  wpp numeric;
  pages numeric;
begin
  -- Derive pages from the raw inputs — `pages_read` is a generated column
  -- and is NULL during BEFORE triggers.
  if new.start_page is not null and new.end_page is not null then
    pages := (new.end_page - new.start_page)::numeric;
  else
    pages := null;
  end if;

  if pages is not null and pages > 0 then
    select coalesce(words_per_physical_page, 250)
      into wpp
    from public.books
    where id = new.book_id;
    if wpp is null then wpp := 250; end if;

    new.verses := round(((pages * wpp) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  elsif new.listening_minutes is not null and new.listening_minutes > 0 then
    new.verses := round(((new.listening_minutes::numeric * 150) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    elsif new.listening_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.listening_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  else
    new.verses := null;
    new.verses_per_hour := null;
  end if;

  if tg_op = 'INSERT' and new.verses is not null and coalesce(new.is_imported, false) = false then
    update public.user_books
      set current_verse = coalesce(current_verse, 0) + new.verses
      where user_id = new.user_id and book_id = new.book_id;
  end if;

  return new;
end;
$$;

-- Also listen to start_page/end_page updates so manual edits recompute.
drop trigger if exists reading_sessions_compute_verses on public.reading_sessions;
create trigger reading_sessions_compute_verses
  before insert or update of start_page, end_page, listening_minutes, duration_minutes, book_id
  on public.reading_sessions
  for each row
  execute function public.compute_session_verses();

-- One-shot repair: recompute verses for every existing row directly. We
-- inline the logic instead of calling `backfill_session_verses()` so this
-- migration runs standalone even if 15 hasn't been applied yet (hosted DBs
-- get migrations out of order when pasted manually).
update public.reading_sessions rs
set
  verses = case
    when rs.pages_read is not null and rs.pages_read > 0 then
      round(
        (rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)::numeric,
        1
      )
    when rs.listening_minutes is not null and rs.listening_minutes > 0 then
      round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
    else null
  end,
  verses_per_hour = case
    when rs.duration_minutes is not null and rs.duration_minutes > 0 then
      case
        when rs.pages_read is not null and rs.pages_read > 0 then
          round(
            ((rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)
              / (rs.duration_minutes / 60.0))::numeric,
            1
          )
        when rs.listening_minutes is not null and rs.listening_minutes > 0 then
          round(
            (((rs.listening_minutes::numeric * 150) / 250)
              / (rs.duration_minutes / 60.0))::numeric,
            1
          )
        else null
      end
    else null
  end
from public.books b
where rs.book_id = b.id;

update public.user_books ub
set current_verse = coalesce(totals.v, 0)
from (
  select user_id, book_id, sum(verses) as v
  from public.reading_sessions
  where verses is not null
    and coalesce(is_imported, false) = false
  group by user_id, book_id
) totals
where ub.user_id = totals.user_id
  and ub.book_id = totals.book_id;

-- Emit missing feed_events for any sessions that landed without one.
-- Shouldn't happen, but if the AFTER trigger ever failed silently (e.g. a
-- books row was missing at emit time), these would become invisible events.
insert into public.feed_events (
  user_id, event_type, session_id, book_id, metadata, created_at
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
    'verses',            rs.verses,
    'verses_per_hour',   rs.verses_per_hour,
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
      else null
    end,
    'is_completion', (
      bk.total_pages is not null
      and rs.end_page is not null
      and rs.end_page >= bk.total_pages
    )
  ),
  rs.created_at
from public.reading_sessions rs
join public.books bk on bk.id = rs.book_id
where not exists (
  select 1 from public.feed_events fe
  where fe.event_type = 'session' and fe.session_id = rs.id
);

-- Sweep ghost feed_events — any `session` row where the session is gone
-- (reset script, user deletion) — to match the user's expectation that a
-- cleared feed stays clear.
delete from public.feed_events fe
  where fe.event_type = 'session'
    and fe.session_id is not null
    and not exists (
      select 1 from public.reading_sessions rs where rs.id = fe.session_id
    );


-- ============================================================
-- 20260424000019_annual_goals.sql
-- ============================================================
-- ============================================================================
-- Annual reading goals
--
-- One row per (user, year, goal_type). MVP only ships goal_type =
-- 'annual_verses' but the column lets us add weekly_verses or
-- books_completed later without a migration.
--
-- `milestones_hit` is a jsonb array of strings ("25", "50", ...) that the
-- session-insert trigger appends to when a percentage threshold is crossed
-- for the first time. The trigger also writes a feed_event so milestones
-- appear in the social feed exactly once.
-- ============================================================================

create table if not exists public.user_goals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  year int not null,
  goal_type text not null default 'annual_verses',
  target_value int not null,
  milestones_hit jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year, goal_type)
);

create index if not exists user_goals_user_year_idx
  on public.user_goals (user_id, year);

alter table public.user_goals enable row level security;

drop policy if exists "user_goals readable to self or follower" on public.user_goals;
drop policy if exists "user_goals readable to self or follower" on public.user_goals;
create policy "user_goals readable to self or follower"
  on public.user_goals for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = user_goals.user_id
    )
  );

drop policy if exists "user_goals writable to self" on public.user_goals;
drop policy if exists "user_goals writable to self" on public.user_goals;
create policy "user_goals writable to self"
  on public.user_goals for insert with check (user_id = auth.uid());

drop policy if exists "user_goals updatable by self" on public.user_goals;
drop policy if exists "user_goals updatable by self" on public.user_goals;
create policy "user_goals updatable by self"
  on public.user_goals for update using (user_id = auth.uid());

drop policy if exists "user_goals deletable by self" on public.user_goals;
drop policy if exists "user_goals deletable by self" on public.user_goals;
create policy "user_goals deletable by self"
  on public.user_goals for delete using (user_id = auth.uid());

-- Allow feed_events to surface goal_milestone events. Add the new event_type
-- to the check constraint if it isn't already there.
do $$
declare
  has_milestone boolean;
begin
  select pg_get_constraintdef(c.oid) ilike '%goal_milestone%'
    into has_milestone
    from pg_constraint c
   where c.conrelid = 'public.feed_events'::regclass
     and c.contype = 'c'
     and c.conname = 'feed_events_event_type_check';
  if not coalesce(has_milestone, false) then
    alter table public.feed_events drop constraint if exists feed_events_event_type_check;
    alter table public.feed_events
      add constraint feed_events_event_type_check
      check (event_type in (
        'session', 'book_started', 'book_finished', 'streak_milestone',
        'goal_milestone'
      ));
  end if;
end $$;

-- Returns the current year's annual verses goal + computed progress.
-- Returns zero rows if the user has no goal row yet → client renders
-- the "Set goal" CTA.
drop function if exists public.get_annual_goal_progress(uuid);

create or replace function public.get_annual_goal_progress(p_user_id uuid)
returns table (
  year int,
  target_value int,
  current_verses numeric,
  percentage numeric,
  projected_total numeric,
  on_track boolean,
  pace_status text,
  needed_per_day numeric,
  milestones_hit jsonb
)
language sql
security invoker
stable
as $$
  with ug as (
    select * from public.user_goals
     where user_id = p_user_id
       and year = extract(year from now())::int
       and goal_type = 'annual_verses'
     limit 1
  ),
  totals as (
    select coalesce(sum(rs.verses), 0)::numeric as v
      from public.reading_sessions rs
     where rs.user_id = p_user_id
       and rs.verses is not null
       and extract(year from rs.created_at)::int = (select year from ug)
  ),
  reckon as (
    select
      ug.year,
      ug.target_value,
      ug.milestones_hit,
      totals.v as current_verses,
      greatest(extract(doy from now())::numeric, 1) as doy,
      -- Days remaining in the year, including today (so a fresh year has 365).
      greatest(
        (date_trunc('year', now()) + interval '1 year' - interval '1 day')::date
          - now()::date + 1,
        1
      )::numeric as days_remaining
    from ug, totals
  )
  select
    r.year,
    r.target_value,
    r.current_verses,
    round((r.current_verses / nullif(r.target_value, 0)) * 100, 1) as percentage,
    round((r.current_verses / r.doy) * 365, 0) as projected_total,
    ((r.current_verses / r.doy) * 365) >= r.target_value as on_track,
    case
      when r.current_verses >= (r.target_value * (r.doy / 365.0)) then 'on_track'
      when r.current_verses >= (r.target_value * (r.doy / 365.0) * 0.85) then 'slightly_behind'
      else 'behind'
    end as pace_status,
    case
      when r.current_verses >= r.target_value then 0::numeric
      else round((r.target_value - r.current_verses) / r.days_remaining, 1)
    end as needed_per_day,
    r.milestones_hit
  from reckon r;
$$;

grant execute on function public.get_annual_goal_progress(uuid) to authenticated;

-- After every (non-imported) session insert, see if the user just crossed a
-- 25/50/75/100 threshold on this year's goal. Each milestone fires exactly
-- once per (user, year) — re-running the trigger after a re-insert is a
-- no-op because the milestone is already in the jsonb array.
create or replace function public.check_goal_milestones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  goal record;
  current_total numeric;
  pct numeric;
  thresholds int[] := array[25, 50, 75, 100];
  t int;
  hit text;
begin
  if coalesce(new.is_imported, false) then
    return new;
  end if;
  if new.verses is null or new.verses <= 0 then
    return new;
  end if;

  select id, target_value, milestones_hit, year
    into goal
    from public.user_goals
   where user_id = new.user_id
     and goal_type = 'annual_verses'
     and year = extract(year from new.created_at)::int
   limit 1;

  if not found or goal.target_value is null or goal.target_value <= 0 then
    return new;
  end if;

  select coalesce(sum(verses), 0)::numeric
    into current_total
    from public.reading_sessions
   where user_id = new.user_id
     and verses is not null
     and extract(year from created_at)::int = goal.year;

  pct := (current_total / goal.target_value) * 100;

  foreach t in array thresholds loop
    hit := t::text;
    if pct >= t and not (goal.milestones_hit ? hit) then
      update public.user_goals
         set milestones_hit = goal.milestones_hit || to_jsonb(hit),
             updated_at = now()
       where id = goal.id;

      -- Refresh the in-memory copy so the next iteration in the same insert
      -- (e.g. a single huge session that crosses 50% AND 75%) also appends.
      goal.milestones_hit := goal.milestones_hit || to_jsonb(hit);

      insert into public.feed_events (
        user_id, event_type, session_id, book_id, metadata, created_at
      ) values (
        new.user_id,
        'goal_milestone',
        new.id,
        new.book_id,
        jsonb_build_object(
          'percentage',     t,
          'current_verses', round(current_total, 1),
          'target_verses',  goal.target_value,
          'year',           goal.year
        ),
        new.created_at
      );
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists session_goal_milestone_trigger on public.reading_sessions;
create trigger session_goal_milestone_trigger
  after insert on public.reading_sessions
  for each row execute function public.check_goal_milestones();

-- Keep updated_at fresh on edits so we can tell when the user re-targets.
create or replace function public.user_goals_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_goals_touch_updated_at on public.user_goals;
create trigger user_goals_touch_updated_at
  before update on public.user_goals
  for each row execute function public.user_goals_touch_updated_at();

notify pgrst, 'reload schema';


-- ============================================================
-- 20260424000020_reflections.sql
-- ============================================================
-- ============================================================================
-- Post-session reflections
--
-- After a reading session, the app may surface a single AI-generated question
-- about the book at the user's current progress. The user's typed response
-- becomes feed content (rendered inside the existing session card, not as a
-- new feed_event).
--
-- Tables:
--   reflection_questions   — pool of questions, AI-generated or seeded fallback
--   user_seen_questions    — join table to avoid re-showing the same question
--   reflections            — the user's response (1:1 with a session)
--
-- Frequency / dedupe state lives on:
--   users.reflection_skip_count, users.reflection_cooloff_until
--   user_books.last_reflection_shown_at
-- ============================================================================

-- ---------- reflection_questions ----------------------------------------------

create table if not exists public.reflection_questions (
  id uuid primary key default uuid_generate_v4(),
  -- nullable: fallback questions (seeded below) apply to any book.
  book_id uuid references public.books(id) on delete cascade,
  -- '0-15' | '15-40' | '40-70' | '70-90' | '90-100'
  progress_bucket text not null check (
    progress_bucket in ('0-15', '15-40', '40-70', '70-90', '90-100')
  ),
  question_text text not null check (length(question_text) between 8 and 240),
  -- 'fallback' (seeded) | 'ai' (claude-generated and cached)
  source text not null default 'ai' check (source in ('fallback', 'ai')),
  created_at timestamptz not null default now()
);

create index if not exists reflection_questions_book_bucket_idx
  on public.reflection_questions (book_id, progress_bucket);
create index if not exists reflection_questions_fallback_bucket_idx
  on public.reflection_questions (progress_bucket)
  where book_id is null;

alter table public.reflection_questions enable row level security;

drop policy if exists "reflection_questions readable to all" on public.reflection_questions;
drop policy if exists "reflection_questions readable to all" on public.reflection_questions;
create policy "reflection_questions readable to all"
  on public.reflection_questions for select using (true);

-- Insert is service-role only via the edge function. No client policy.

-- ---------- user_seen_questions -----------------------------------------------

create table if not exists public.user_seen_questions (
  user_id uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.reflection_questions(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index if not exists user_seen_questions_user_idx
  on public.user_seen_questions (user_id);

alter table public.user_seen_questions enable row level security;

drop policy if exists "user_seen_questions self read" on public.user_seen_questions;
drop policy if exists "user_seen_questions self read" on public.user_seen_questions;
create policy "user_seen_questions self read"
  on public.user_seen_questions for select using (user_id = auth.uid());

drop policy if exists "user_seen_questions self write" on public.user_seen_questions;
drop policy if exists "user_seen_questions self write" on public.user_seen_questions;
create policy "user_seen_questions self write"
  on public.user_seen_questions for insert with check (user_id = auth.uid());

-- ---------- reflections -------------------------------------------------------

create table if not exists public.reflections (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  question_id uuid references public.reflection_questions(id) on delete set null,
  -- Denormalized so the question text survives if reflection_questions is
  -- pruned and so feed cards don't need a join.
  question_text text not null,
  response_text text not null check (
    length(trim(response_text)) between 1 and 280
  ),
  progress_percentage int check (progress_percentage between 0 and 100),
  created_at timestamptz not null default now(),
  unique (session_id)
);

create index if not exists reflections_user_created_idx
  on public.reflections (user_id, created_at desc);
create index if not exists reflections_book_created_idx
  on public.reflections (book_id, created_at desc);
create index if not exists reflections_session_idx
  on public.reflections (session_id);

alter table public.reflections enable row level security;

-- Same visibility model as feed_events / sessions: self + people who follow you.
drop policy if exists "reflections readable to self or follower" on public.reflections;
drop policy if exists "reflections readable to self or follower" on public.reflections;
create policy "reflections readable to self or follower"
  on public.reflections for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = reflections.user_id
    )
  );

drop policy if exists "reflections writable to self" on public.reflections;
drop policy if exists "reflections writable to self" on public.reflections;
create policy "reflections writable to self"
  on public.reflections for insert with check (user_id = auth.uid());

drop policy if exists "reflections deletable by self" on public.reflections;
drop policy if exists "reflections deletable by self" on public.reflections;
create policy "reflections deletable by self"
  on public.reflections for delete using (user_id = auth.uid());

-- No update policy: reflections are immutable once submitted.

-- ---------- columns on users / user_books -------------------------------------

alter table public.users
  add column if not exists reflection_skip_count int not null default 0,
  add column if not exists reflection_cooloff_until timestamptz;

alter table public.user_books
  add column if not exists last_reflection_shown_at timestamptz;

-- ---------- helpers -----------------------------------------------------------

-- Returns the progress bucket label for a percentage.
create or replace function public.reflection_bucket(p_pct numeric)
returns text
language sql
immutable
as $$
  select case
    when p_pct is null then '0-15'
    when p_pct < 15 then '0-15'
    when p_pct < 40 then '15-40'
    when p_pct < 70 then '40-70'
    when p_pct < 90 then '70-90'
    else '90-100'
  end;
$$;

-- Pull a reflection question the user hasn't seen yet for a given book +
-- bucket. Prefers book-specific questions; falls back to generic fallback
-- questions in the same bucket. Returns zero rows if everything's been seen
-- (caller should then ask the edge function to generate a new one).
drop function if exists public.next_reflection_question(uuid, uuid, text);
create or replace function public.next_reflection_question(
  p_user_id uuid,
  p_book_id uuid,
  p_bucket text
) returns table (
  id uuid,
  book_id uuid,
  progress_bucket text,
  question_text text,
  source text
)
language sql
security invoker
stable
as $$
  with seen as (
    select question_id from public.user_seen_questions where user_id = p_user_id
  )
  select q.id, q.book_id, q.progress_bucket, q.question_text, q.source
    from public.reflection_questions q
   where q.progress_bucket = p_bucket
     and q.id not in (select question_id from seen)
     and (q.book_id = p_book_id or q.book_id is null)
   order by
     -- Prefer book-specific over generic, and AI-generated over seeded.
     (q.book_id is null) asc,
     (q.source = 'fallback') asc,
     random()
   limit 1;
$$;

grant execute on function public.next_reflection_question(uuid, uuid, text) to authenticated;
grant execute on function public.reflection_bucket(numeric) to authenticated;

-- ---------- seed fallback questions -------------------------------------------
-- 4 per progress bucket × 5 buckets = 20 generic fallbacks. Phrased to avoid
-- assumptions about plot: open-ended prompts about the reader's experience.

-- Idempotent re-seed: clear the generic fallbacks first so re-running this
-- script doesn't accumulate duplicate rows (they have no natural unique key).
delete from public.reflection_questions where source = 'fallback' and book_id is null;

insert into public.reflection_questions (book_id, progress_bucket, question_text, source)
values
  -- 0-15: just starting
  (null, '0-15', 'What pulled you into picking this book up?', 'fallback'),
  (null, '0-15', 'What''s your first impression of the writing?', 'fallback'),
  (null, '0-15', 'Which character or voice has caught your attention so far?', 'fallback'),
  (null, '0-15', 'What are you hoping this book will give you?', 'fallback'),
  -- 15-40: settling in
  (null, '15-40', 'What''s a line or moment you''ve underlined (or wanted to)?', 'fallback'),
  (null, '15-40', 'How does this book make you feel while you''re reading it?', 'fallback'),
  (null, '15-40', 'Is the book what you expected it would be?', 'fallback'),
  (null, '15-40', 'What question is the book starting to ask you?', 'fallback'),
  -- 40-70: middle
  (null, '40-70', 'What''s sticking with you between reading sessions?', 'fallback'),
  (null, '40-70', 'Which character do you understand more than you did at the start?', 'fallback'),
  (null, '40-70', 'What''s a passage you''d read to a friend right now?', 'fallback'),
  (null, '40-70', 'How is your view of the story changing?', 'fallback'),
  -- 70-90: heading toward the end
  (null, '70-90', 'What do you most want to know before this book ends?', 'fallback'),
  (null, '70-90', 'Which choice or moment feels like it''s been earned?', 'fallback'),
  (null, '70-90', 'What''s a quiet detail you don''t want to forget?', 'fallback'),
  (null, '70-90', 'Where do you hope the ending lands?', 'fallback'),
  -- 90-100: finishing
  (null, '90-100', 'How did this book leave you?', 'fallback'),
  (null, '90-100', 'What''s the one thing you''ll carry with you from this read?', 'fallback'),
  (null, '90-100', 'Who comes to mind that you want to share this book with?', 'fallback'),
  (null, '90-100', 'What''s a sentence you''d use to describe this book to someone who hasn''t read it?', 'fallback')
on conflict do nothing;

notify pgrst, 'reload schema';


-- ============================================================
-- 20260424000021_feed_metadata_refresh.sql
-- ============================================================
-- Refresh feed_events.metadata for every session event from the current
-- state of reading_sessions + books.
--
-- Why this is needed: the verses_feed backfill in migration 16 patched
-- metadata->>verses, but at that point rs.verses was still NULL because the
-- BEFORE trigger that computed it didn't see pages_read (the generated-column
-- bug fixed in migration 18). So the verses patch was a no-op for every
-- pre-existing row, and the feed cards have been rendering with empty
-- headlines (no book title, no verses) and degenerate stat rows ever since.
--
-- The fix: rebuild metadata top-to-bottom for every session feed_event,
-- preserving created_at and counters, so headline + stat row + progress all
-- render correctly. Idempotent — safe to re-run.
update public.feed_events fe
set metadata = jsonb_build_object(
  'pages_read',        rs.pages_read,
  'duration_minutes',  rs.duration_minutes,
  'listening_minutes', rs.listening_minutes,
  'pages_per_hour',    rs.pages_per_hour,
  'verses',            rs.verses,
  'verses_per_hour',   rs.verses_per_hour,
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
    else null
  end,
  'is_completion', (
    bk.total_pages is not null
    and rs.end_page is not null
    and rs.end_page >= bk.total_pages
  )
)
from public.reading_sessions rs
join public.books bk on bk.id = rs.book_id
where fe.event_type = 'session'
  and fe.session_id = rs.id;


-- ============================================================
-- 20260424000022_feed_events_finish.sql
-- ============================================================
-- Finishes migration 12 on hosted DBs where only the feed_events table
-- creation landed but the props/comments FK swap and RPC redefinition
-- silently skipped. Safe because props/comments are empty here — nothing
-- to migrate, just schema swap + RPC.

-- ========== props / comments → feed_event_id ==========
alter table public.props
  add column if not exists feed_event_id uuid references public.feed_events(id) on delete cascade;
alter table public.comments
  add column if not exists feed_event_id uuid references public.feed_events(id) on delete cascade;

-- Map any straggler rows (no-op when both tables are empty). Guarded on the
-- legacy session_id column: on a fresh DB migration 12 already dropped it and
-- did this mapping, so these are pure repair steps for half-applied prod DBs.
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

delete from public.props where feed_event_id is null;
delete from public.comments where feed_event_id is null;

-- Swap props PK from (user_id, session_id) to (user_id, feed_event_id).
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

-- ========== prop / comment counter triggers ==========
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

-- ========== get_activity_feed (new shape: id, event_type, metadata) ==========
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

-- ========== get_user_profile_feed (same new shape) ==========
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

notify pgrst, 'reload schema';


-- ============================================================
-- 20260424000023_feed_events_backfill.sql
-- ============================================================
-- Backfill feed_events for any reading_sessions that don't have a matching
-- 'session' event. Migrations 12 + 22 handled the schema cutover, but if a
-- session row was inserted while the session_feed_event_trigger wasn't fully
-- in place (or was created before migration 12 ran on this DB), it can be
-- left without an emitted event. The symptom users hit is empty profile
-- activity even when they obviously have logged sessions.
--
-- Safe to re-run: only inserts events for session_ids that don't already
-- have a row in feed_events.

insert into public.feed_events (
  user_id, event_type, session_id, book_id, metadata, created_at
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
    'verses',            rs.verses,
    'verses_per_hour',   rs.verses_per_hour,
    'book_title',        bk.title,
    'book_author',       bk.author,
    'book_cover_url',    bk.cover_url,
    'book_total_pages',  bk.total_pages,
    'book_progress_pct', case
      when bk.total_pages is not null and bk.total_pages > 0 and rs.end_page is not null
        then round((rs.end_page::numeric / bk.total_pages) * 100)::int
      else null
    end,
    'is_completion', (
      bk.total_pages is not null
      and rs.end_page is not null
      and rs.end_page >= bk.total_pages
    )
  ),
  rs.created_at
from public.reading_sessions rs
join public.books bk on bk.id = rs.book_id
where not exists (
  select 1 from public.feed_events fe
  where fe.session_id = rs.id and fe.event_type = 'session'
);

notify pgrst, 'reload schema';


-- ============================================================
-- 20260424000024_friend_recommendations.sql
-- ============================================================
-- Friend recommendations: surface readers to discover without typing.
--
-- Returns up to p_limit users not yet followed by p_user_id (and not p_user_id
-- themselves), each tagged with a `reason`:
--   'mutual'  — followed by at least one person p_user_id already follows
--   'active'  — top reader by pages this month
--   'new'     — recently joined (created in the last 30 days)
--
-- We rank by reason priority (mutual > active > new) then by activity, so the
-- most relevant suggestions show first. The `mutual_count` and
-- `pages_this_month` columns let the UI render contextual subtitles like
-- "Followed by 3 people you follow" or "1,240 pages this month".

create or replace function public.get_friend_recommendations(
  p_user_id uuid,
  p_limit int default 20
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  reason text,
  mutual_count int,
  pages_this_month int,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with my_follows as (
    select following_id from public.follows where follower_id = p_user_id
  ),
  candidates as (
    select u.id, u.username, u.display_name, u.avatar_url, u.bio, u.created_at
      from public.users u
     where u.id <> p_user_id
       and u.id not in (select following_id from my_follows)
  ),
  mutuals as (
    -- People followed by anyone p_user_id follows
    select f.following_id as id, count(distinct f.follower_id)::int as mutual_count
      from public.follows f
     where f.follower_id in (select following_id from my_follows)
       and f.following_id <> p_user_id
       and f.following_id not in (select following_id from my_follows)
     group by f.following_id
  ),
  monthly as (
    select s.user_id as id, sum(s.pages_read)::int as pages_this_month
      from public.reading_sessions s
     where s.created_at >= date_trunc('month', now())
     group by s.user_id
  )
  select c.id, c.username, c.display_name, c.avatar_url, c.bio,
         case
           when m.mutual_count is not null and m.mutual_count > 0 then 'mutual'
           when coalesce(mo.pages_this_month, 0) > 0 then 'active'
           when c.created_at >= now() - interval '30 days' then 'new'
           else 'active'
         end as reason,
         coalesce(m.mutual_count, 0) as mutual_count,
         coalesce(mo.pages_this_month, 0) as pages_this_month,
         c.created_at
    from candidates c
    left join mutuals m on m.id = c.id
    left join monthly mo on mo.id = c.id
   order by
     case
       when m.mutual_count is not null and m.mutual_count > 0 then 0
       when coalesce(mo.pages_this_month, 0) > 0 then 1
       when c.created_at >= now() - interval '30 days' then 2
       else 3
     end,
     coalesce(m.mutual_count, 0) desc,
     coalesce(mo.pages_this_month, 0) desc,
     c.created_at desc nulls last
   limit p_limit;
$$;

grant execute on function public.get_friend_recommendations(uuid, int) to authenticated;

notify pgrst, 'reload schema';

