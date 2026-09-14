-- Ground-zero reset for a single user's reading history. Run this in the
-- Supabase SQL editor (or via `supabase db execute`) — it is intentionally
-- NOT a migration, so it won't replay in other environments.
--
-- Target: alinawangxuan15
-- Wipes:  reading_sessions, related feed_events, resets user_books progress
-- Keeps:  user row, book shelf (user_books), follows/followers, profile

do $$
declare
  uid uuid;
  deleted_sessions int;
  deleted_feed int;
begin
  select id into uid from public.users where username = 'alinawangxuan15';
  if uid is null then
    raise exception 'User alinawangxuan15 not found';
  end if;

  -- Feed events first (they reference sessions)
  with d as (
    delete from public.feed_events where user_id = uid returning 1
  )
  select count(*) into deleted_feed from d;

  -- Sessions
  with d as (
    delete from public.reading_sessions where user_id = uid returning 1
  )
  select count(*) into deleted_sessions from d;

  -- Reset progress on every shelf entry (keep the books, zero the progress)
  update public.user_books
     set current_page = 0,
         current_verse = 0,
         total_time_minutes = 0,
         average_pace = null,
         started_at = null,
         finished_at = null,
         status = case when status = 'finished' then 'want_to_read' else status end
   where user_id = uid;

  -- Streak rows if present (table added by migration 11)
  delete from public.user_streaks where user_id = uid;

  raise notice 'Reset complete for %: % sessions, % feed events', uid, deleted_sessions, deleted_feed;
end $$;
