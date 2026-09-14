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

create policy "notifications readable by owner"
  on public.notifications for select using (auth.uid() = user_id);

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

create policy "push_tokens select own"
  on public.push_tokens for select using (auth.uid() = user_id);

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
