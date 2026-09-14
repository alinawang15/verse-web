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
