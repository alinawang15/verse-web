-- Backfill verses for all pre-existing reading_sessions. Handles both
-- page-based and audiobook sessions and rebuilds user_books.current_verse.
-- Safe to re-run after enrichment populates real words_per_physical_page
-- values (the recalc trigger also handles this path in real time going forward).

create or replace function public.backfill_session_verses()
returns int
language plpgsql
as $$
declare
  updated_count int := 0;
begin
  with recomputed as (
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
    where rs.book_id = b.id
    returning rs.id
  )
  select count(*) into updated_count from recomputed;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where verses is not null
      and is_imported = false
    group by user_id, book_id
  ) totals
  where ub.user_id = totals.user_id
    and ub.book_id = totals.book_id;

  return updated_count;
end;
$$;

grant execute on function public.backfill_session_verses() to authenticated;

-- Run once on migration apply. Safe to re-run later via rpc.
select public.backfill_session_verses();
