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
