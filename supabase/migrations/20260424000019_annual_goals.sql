-- ============================================================================
-- Annual reading goals
--
-- One row per (user, year, goal_type). MVP only ships goal_type =
-- 'annual_verses' but the column lets us add weekly_verses or
-- books_completed later without a migration.
--
-- `milestones_hit` is a jsonb array of strings ("25", "50", ...) that the
-- session-insert trigger appends to when a percentage threshold is crossed
-- for the first time. The trigger also writes a feed_event so milestones
-- appear in the social feed exactly once.
-- ============================================================================

create table if not exists public.user_goals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  year int not null,
  goal_type text not null default 'annual_verses',
  target_value int not null,
  milestones_hit jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year, goal_type)
);

create index if not exists user_goals_user_year_idx
  on public.user_goals (user_id, year);

alter table public.user_goals enable row level security;

drop policy if exists "user_goals readable to self or follower" on public.user_goals;
create policy "user_goals readable to self or follower"
  on public.user_goals for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = user_goals.user_id
    )
  );

drop policy if exists "user_goals writable to self" on public.user_goals;
create policy "user_goals writable to self"
  on public.user_goals for insert with check (user_id = auth.uid());

drop policy if exists "user_goals updatable by self" on public.user_goals;
create policy "user_goals updatable by self"
  on public.user_goals for update using (user_id = auth.uid());

drop policy if exists "user_goals deletable by self" on public.user_goals;
create policy "user_goals deletable by self"
  on public.user_goals for delete using (user_id = auth.uid());

-- Allow feed_events to surface goal_milestone events. Add the new event_type
-- to the check constraint if it isn't already there.
do $$
declare
  has_milestone boolean;
begin
  select pg_get_constraintdef(c.oid) ilike '%goal_milestone%'
    into has_milestone
    from pg_constraint c
   where c.conrelid = 'public.feed_events'::regclass
     and c.contype = 'c'
     and c.conname = 'feed_events_event_type_check';
  if not coalesce(has_milestone, false) then
    alter table public.feed_events drop constraint if exists feed_events_event_type_check;
    alter table public.feed_events
      add constraint feed_events_event_type_check
      check (event_type in (
        'session', 'book_started', 'book_finished', 'streak_milestone',
        'goal_milestone'
      ));
  end if;
end $$;

-- Returns the current year's annual verses goal + computed progress.
-- Returns zero rows if the user has no goal row yet → client renders
-- the "Set goal" CTA.
drop function if exists public.get_annual_goal_progress(uuid);

create or replace function public.get_annual_goal_progress(p_user_id uuid)
returns table (
  year int,
  target_value int,
  current_verses numeric,
  percentage numeric,
  projected_total numeric,
  on_track boolean,
  pace_status text,
  needed_per_day numeric,
  milestones_hit jsonb
)
language sql
security invoker
stable
as $$
  with ug as (
    select * from public.user_goals
     where user_id = p_user_id
       and year = extract(year from now())::int
       and goal_type = 'annual_verses'
     limit 1
  ),
  totals as (
    select coalesce(sum(rs.verses), 0)::numeric as v
      from public.reading_sessions rs
     where rs.user_id = p_user_id
       and rs.verses is not null
       and extract(year from rs.created_at)::int = (select year from ug)
  ),
  reckon as (
    select
      ug.year,
      ug.target_value,
      ug.milestones_hit,
      totals.v as current_verses,
      greatest(extract(doy from now())::numeric, 1) as doy,
      -- Days remaining in the year, including today (so a fresh year has 365).
      greatest(
        (date_trunc('year', now()) + interval '1 year' - interval '1 day')::date
          - now()::date + 1,
        1
      )::numeric as days_remaining
    from ug, totals
  )
  select
    r.year,
    r.target_value,
    r.current_verses,
    round((r.current_verses / nullif(r.target_value, 0)) * 100, 1) as percentage,
    round((r.current_verses / r.doy) * 365, 0) as projected_total,
    ((r.current_verses / r.doy) * 365) >= r.target_value as on_track,
    case
      when r.current_verses >= (r.target_value * (r.doy / 365.0)) then 'on_track'
      when r.current_verses >= (r.target_value * (r.doy / 365.0) * 0.85) then 'slightly_behind'
      else 'behind'
    end as pace_status,
    case
      when r.current_verses >= r.target_value then 0::numeric
      else round((r.target_value - r.current_verses) / r.days_remaining, 1)
    end as needed_per_day,
    r.milestones_hit
  from reckon r;
$$;

grant execute on function public.get_annual_goal_progress(uuid) to authenticated;

-- After every (non-imported) session insert, see if the user just crossed a
-- 25/50/75/100 threshold on this year's goal. Each milestone fires exactly
-- once per (user, year) — re-running the trigger after a re-insert is a
-- no-op because the milestone is already in the jsonb array.
create or replace function public.check_goal_milestones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  goal record;
  current_total numeric;
  pct numeric;
  thresholds int[] := array[25, 50, 75, 100];
  t int;
  hit text;
begin
  if coalesce(new.is_imported, false) then
    return new;
  end if;
  if new.verses is null or new.verses <= 0 then
    return new;
  end if;

  select id, target_value, milestones_hit, year
    into goal
    from public.user_goals
   where user_id = new.user_id
     and goal_type = 'annual_verses'
     and year = extract(year from new.created_at)::int
   limit 1;

  if not found or goal.target_value is null or goal.target_value <= 0 then
    return new;
  end if;

  select coalesce(sum(verses), 0)::numeric
    into current_total
    from public.reading_sessions
   where user_id = new.user_id
     and verses is not null
     and extract(year from created_at)::int = goal.year;

  pct := (current_total / goal.target_value) * 100;

  foreach t in array thresholds loop
    hit := t::text;
    if pct >= t and not (goal.milestones_hit ? hit) then
      update public.user_goals
         set milestones_hit = goal.milestones_hit || to_jsonb(hit),
             updated_at = now()
       where id = goal.id;

      -- Refresh the in-memory copy so the next iteration in the same insert
      -- (e.g. a single huge session that crosses 50% AND 75%) also appends.
      goal.milestones_hit := goal.milestones_hit || to_jsonb(hit);

      insert into public.feed_events (
        user_id, event_type, session_id, book_id, metadata, created_at
      ) values (
        new.user_id,
        'goal_milestone',
        new.id,
        new.book_id,
        jsonb_build_object(
          'percentage',     t,
          'current_verses', round(current_total, 1),
          'target_verses',  goal.target_value,
          'year',           goal.year
        ),
        new.created_at
      );
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists session_goal_milestone_trigger on public.reading_sessions;
create trigger session_goal_milestone_trigger
  after insert on public.reading_sessions
  for each row execute function public.check_goal_milestones();

-- Keep updated_at fresh on edits so we can tell when the user re-targets.
create or replace function public.user_goals_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_goals_touch_updated_at on public.user_goals;
create trigger user_goals_touch_updated_at
  before update on public.user_goals
  for each row execute function public.user_goals_touch_updated_at();

notify pgrst, 'reload schema';
