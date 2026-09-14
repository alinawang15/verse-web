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
