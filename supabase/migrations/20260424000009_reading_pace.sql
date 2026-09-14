-- Smart end-page pre-fill:
--   1. Track what we suggested vs. what the user saved, so we can tune the
--      estimate over time.
--   2. Surface each user's reading pace as an RPC so the client can pre-fill
--      the end page the moment the completion sheet opens.

alter table public.reading_sessions
  add column if not exists estimated_end_page int,
  add column if not exists user_adjusted boolean;

-- Pages-per-minute over the user's last 10 qualifying sessions.
--
-- Qualifying = `pages_read > 0` and `duration_minutes > 0` (we already have
-- `pages_read` as a generated column, but it's null for audiobook rows). New
-- users with < 3 sessions fall back to 0.75 pg/min (~45 pg/hr, roughly the
-- adult average).
--
-- Returns both the pace and the count of qualifying sessions so the client
-- can show a different label when we're falling back to the global default
-- ("average reading speed" vs "your reading pace") without a second round-trip.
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
