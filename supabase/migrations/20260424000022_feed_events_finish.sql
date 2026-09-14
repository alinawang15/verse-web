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
