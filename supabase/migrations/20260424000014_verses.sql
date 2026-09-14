-- Verses: a 250-word standardized unit that neutralizes page-count variance
-- across editions (hardcover vs. paperback vs. large print vs. Kindle) and
-- across formats (physical pages vs. audiobook listening minutes).
--
-- Every book gets an estimated word count and a conversion factor
-- (words_per_physical_page). Every reading_session gets a `verses` value:
--   - For page-based reads: pages_read * (words_per_physical_page / 250)
--   - For audiobook sessions: (listening_minutes * 150) / 250
--     (150 wpm = industry-standard audiobook narration speed; puts a
--     30-minute listen at ~18 verses, roughly on par with 30-min reading.)
-- All competitive features (leaderboards, challenges, pace comparisons) use
-- verses. Raw pages are kept for personal-stats display and the smart-end-
-- page pre-fill.

-- ========== Book catalog ==========
alter table public.books
  add column if not exists estimated_word_count int,
  add column if not exists standardized_pages int,
  add column if not exists word_count_source text check (
    word_count_source in (
      'api_google',
      'api_openlibrary',
      'calculated_from_pages',
      'user_provided',
      'community_average'
    )
  ),
  add column if not exists words_per_physical_page numeric;

create index if not exists books_missing_word_count_idx
  on public.books (id)
  where estimated_word_count is null;

-- ========== Sessions ==========
alter table public.reading_sessions
  add column if not exists verses numeric,
  add column if not exists verses_per_hour numeric;

-- ========== User_books ==========
alter table public.user_books
  add column if not exists current_verse numeric not null default 0;

-- ========== Verse computation trigger ==========
--
-- Fires before insert/update of reading_sessions. Two paths:
--   1. Page-based sessions (pages_read > 0): verses derived from
--      words_per_physical_page, falling back to 250 wpp if unknown so the
--      math is never null.
--   2. Audiobook sessions (listening_minutes > 0, no pages_read): verses
--      derived from a 150 wpm narration assumption.
-- On INSERT of a non-imported session, roll the delta into
-- user_books.current_verse. Imports are tracked separately so the cumulative
-- counter matches real reading activity.
create or replace function public.compute_session_verses()
returns trigger
language plpgsql
as $$
declare
  wpp numeric;
begin
  if new.pages_read is not null and new.pages_read > 0 then
    select coalesce(words_per_physical_page, 250)
      into wpp
    from public.books
    where id = new.book_id;
    if wpp is null then wpp := 250; end if;

    new.verses := round(((new.pages_read::numeric * wpp) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  elsif new.listening_minutes is not null and new.listening_minutes > 0 then
    -- Audiobook: 150 words/minute narration baseline.
    new.verses := round(((new.listening_minutes::numeric * 150) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    elsif new.listening_minutes > 0 then
      -- No duration recorded but we have listening minutes; treat the listen
      -- duration as the session duration for pace purposes.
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

  if tg_op = 'INSERT' and new.verses is not null and new.is_imported = false then
    update public.user_books
      set current_verse = coalesce(current_verse, 0) + new.verses
      where user_id = new.user_id and book_id = new.book_id;
  end if;

  return new;
end;
$$;

drop trigger if exists reading_sessions_compute_verses on public.reading_sessions;
create trigger reading_sessions_compute_verses
  before insert or update of pages_read, listening_minutes, duration_minutes, book_id
  on public.reading_sessions
  for each row
  execute function public.compute_session_verses();

-- ========== Recalc-on-book-update ==========
--
-- When a book's words_per_physical_page changes (typically because the word
-- count engine got better data), every session for that book has a stale
-- verses value. Recompute them inline and rebuild current_verse for anyone
-- who owns the book. This runs whenever the word-count enrichment writes a
-- new wpp; the NEW = OLD shortcut keeps the no-op UPDATE cheap.
create or replace function public.recalc_book_verses()
returns trigger
language plpgsql
as $$
begin
  if new.words_per_physical_page is null then return new; end if;
  if old.words_per_physical_page is not distinct from new.words_per_physical_page then
    return new;
  end if;

  update public.reading_sessions rs
  set
    verses = case
      when rs.pages_read is not null and rs.pages_read > 0 then
        round(((rs.pages_read::numeric * new.words_per_physical_page) / 250)::numeric, 1)
      when rs.listening_minutes is not null and rs.listening_minutes > 0 then
        round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
      else null
    end,
    verses_per_hour = case
      when rs.duration_minutes is not null and rs.duration_minutes > 0 then
        case
          when rs.pages_read is not null and rs.pages_read > 0 then
            round(
              (((rs.pages_read::numeric * new.words_per_physical_page) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          when rs.listening_minutes is not null and rs.listening_minutes > 0 then
            round(
              (((rs.listening_minutes::numeric * 150) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          else null
        end
      else null
    end
  where rs.book_id = new.id;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where book_id = new.id
      and verses is not null
      and is_imported = false
    group by user_id, book_id
  ) totals
  where ub.book_id = new.id
    and ub.user_id = totals.user_id;

  return new;
end;
$$;

drop trigger if exists books_recalc_verses on public.books;
create trigger books_recalc_verses
  after update of words_per_physical_page on public.books
  for each row
  execute function public.recalc_book_verses();

-- ========== Pace RPC with both units ==========
--
-- Smart end-page pre-fill uses raw_pages_per_minute (because the user is
-- entering physical page numbers). verses_per_minute is surfaced for display
-- and cross-user comparison where the unit needs to be edition- and format-
-- neutral.
drop function if exists public.get_user_reading_pace(uuid);

create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  raw_pages_per_minute float,
  verses_per_minute float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes, verses
    from public.reading_sessions
    where user_id = p_user_id
      and is_imported = false
      and pages_read is not null
      and pages_read > 0
      and duration_minutes > 0
    order by created_at desc
    limit 10
  ),
  agg as (
    select
      count(*)::int as c,
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pages,
      coalesce(avg(case when verses is not null
                        then verses::float / duration_minutes
                        else null end), 0.0) as avg_verses
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as pace,
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as raw_pages_per_minute,
    case when agg.c < 3 then 0.75::float else agg.avg_verses end as verses_per_minute,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;
