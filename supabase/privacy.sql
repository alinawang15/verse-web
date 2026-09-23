-- ============================================================================
-- Per-book privacy: a reader can mark a book private so its reading activity
-- is hidden from everyone else (shelf row, sessions, feed events), while still counting
-- toward their own totals. Paste this whole file into the Supabase SQL editor
-- and run it once. It is idempotent and safe to re-run.
-- ============================================================================

-- 1. The flag, on the per-user shelf row.
alter table public.user_books
  add column if not exists is_private boolean not null default false;

-- 2. A SECURITY DEFINER helper so RLS policies can check privacy even though
--    the *viewer* has no rights to read someone else's user_books row.
create or replace function public.book_is_private(p_user uuid, p_book uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.user_books ub
    where ub.user_id = p_user
      and ub.book_id = p_book
      and ub.is_private
  );
$$;

grant execute on function public.book_is_private(uuid, uuid) to authenticated;

-- 3. reading_sessions: still readable by anyone, EXCEPT sessions for a book the
--    owner marked private. The owner always sees their own.
drop policy if exists "sessions readable by anyone" on public.reading_sessions;
create policy "sessions readable by anyone"
  on public.reading_sessions for select using (
    user_id = auth.uid()
    or not public.book_is_private(user_id, book_id)
  );

-- 4. feed_events: follower-or-self, minus events for a private book. Events
--    with no book (e.g. streak milestones) are unaffected.
drop policy if exists "feed_events readable to follower or self" on public.feed_events;
create policy "feed_events readable to follower or self"
  on public.feed_events for select using (
    user_id = auth.uid()
    or (
      exists (
        select 1 from public.follows
        where follower_id = auth.uid() and following_id = feed_events.user_id
      )
      and (book_id is null or not public.book_is_private(user_id, book_id))
    )
  );

-- 5. user_books: the shelf row itself (status, progress, rating, and the
--    is_private flag) must not be readable by others either, or a viewer could
--    list exactly which books are private. The owner still sees every row.
drop policy if exists "user_books readable by anyone" on public.user_books;
drop policy if exists "user_books readable unless private" on public.user_books;
create policy "user_books readable unless private"
  on public.user_books for select using (
    user_id = auth.uid()
    or not is_private
  );

notify pgrst, 'reload schema';
