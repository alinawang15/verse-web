-- Goodreads (and other) historical imports create synthetic reading_sessions so
-- the user's heatmap and "books read" stats have something to show. These are
-- NOT real reading activity, so they must be excluded from anything that looks
-- at pace, streaks, or pages/hour.

alter table public.reading_sessions
  add column if not exists is_imported boolean not null default false;

create index if not exists reading_sessions_user_not_imported_idx
  on public.reading_sessions (user_id, created_at desc)
  where is_imported = false;

-- Re-declare pace RPC to exclude imported sessions. An imported session has
-- `duration_minutes = 0`, which the existing filter already rejects, but we
-- make it explicit so future imports that carry a non-zero duration (e.g.,
-- if a source logs reading time) don't contaminate the pace estimate.
create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes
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
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pace
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pace end as pace,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;
