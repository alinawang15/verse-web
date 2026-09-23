-- Shelf-row import metadata written by the Goodreads CSV import
-- (lib/goodreads-import.ts). These were only ever defined in the one-shot
-- bootstrap script, which never reached production, so every import insert
-- failed with "Could not find the 'import_source' column".

alter table public.user_books
  add column if not exists goodreads_book_id text,
  add column if not exists imported_at timestamptz,
  add column if not exists import_source text;

create index if not exists user_books_goodreads_id_idx
  on public.user_books (user_id, goodreads_book_id)
  where goodreads_book_id is not null;
