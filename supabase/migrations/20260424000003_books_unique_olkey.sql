-- Dedupe books by Open Library key.
-- Partial unique index so multiple manual-entry books (null open_library_key) are allowed.
create unique index if not exists books_open_library_key_unique
  on public.books (open_library_key)
  where open_library_key is not null;
