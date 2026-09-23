-- ============================================================================
-- Atomic session logging. Logging a session used to be four or five separate
-- client round-trips (shelf upsert, session insert, current_page bump,
-- auto-finish), several with ignored errors, so a failure midway left the shelf
-- and the session log disagreeing. This function does all of it in one
-- transaction.
--
-- SECURITY INVOKER: every statement still runs under the caller's RLS, so a
-- user can only touch their own shelf and sessions. The step order is the same
-- as the old client code, so the feed_event triggers behave identically
-- (book_started emits first, then the session event dedupes it).
-- ============================================================================

create or replace function public.log_reading_session(
  p_book_id uuid,
  p_duration_minutes int,
  p_client_id text,
  p_is_live boolean default false,
  p_start_page int default null,
  p_end_page int default null,
  p_format text default null,
  p_note text default null,
  p_rating int default null
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_total int;
  v_session_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_client_id is null or length(p_client_id) = 0 then
    raise exception 'client_id is required' using errcode = '22023';
  end if;

  -- Idempotency: a retry of a request that already committed returns the
  -- original session instead of logging it twice.
  select id into v_session_id
  from public.reading_sessions
  where client_id = p_client_id and user_id = v_uid;
  if found then
    return v_session_id;
  end if;

  -- 1. Put the book on the shelf as "reading" (finished books stay finished).
  select status into v_status
  from public.user_books
  where user_id = v_uid and book_id = p_book_id
  for update;

  if not found then
    insert into public.user_books (user_id, book_id, status, current_page, started_at)
    values (v_uid, p_book_id, 'reading', 0, now());
  elsif v_status not in ('reading', 'finished') then
    update public.user_books
       set status = 'reading', started_at = now()
     where user_id = v_uid and book_id = p_book_id;
  end if;

  -- 2. The session. pages_read, pages_per_hour and verses are generated/trigger
  --    columns, so they are not set here.
  insert into public.reading_sessions (
    user_id, book_id, start_page, end_page, duration_minutes, format,
    note, rating, is_live, is_estimated, client_id
  ) values (
    v_uid, p_book_id, p_start_page, p_end_page, p_duration_minutes, p_format,
    nullif(btrim(p_note), ''), p_rating, coalesce(p_is_live, false), false, p_client_id
  )
  returning id into v_session_id;

  -- 3. Advance current_page to the furthest page reached, and auto-finish on
  --    the last page (finishing is never a manual toggle).
  if p_end_page is not null then
    update public.user_books
       set current_page = p_end_page
     where user_id = v_uid and book_id = p_book_id and current_page < p_end_page;

    select total_pages into v_total from public.books where id = p_book_id;
    if v_total is not null and v_total > 0 and p_end_page >= v_total then
      update public.user_books
         set status = 'finished', finished_at = now()
       where user_id = v_uid and book_id = p_book_id and status <> 'finished';
    end if;
  end if;

  return v_session_id;
end;
$$;

revoke execute on function public.log_reading_session(uuid, int, text, boolean, int, int, text, text, int) from public, anon;
grant execute on function public.log_reading_session(uuid, int, text, boolean, int, int, text, text, int) to authenticated;

notify pgrst, 'reload schema';
