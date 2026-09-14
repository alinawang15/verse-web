-- Reading streaks.
--
-- Definitions:
--   A streak = consecutive calendar days (in the user's local timezone) with
--   at least one reading_sessions row where duration_minutes >= 5. Missing a
--   day resets the count; a user gets one "streak freeze" per Mon–Sun that
--   automatically covers a single missed day.
--
-- Moving parts in this file:
--   1. users.timezone column (IANA name, e.g. 'America/New_York').
--   2. user_streaks table — the durable state machine.
--   3. update_streak() trigger on reading_sessions inserts.
--   4. award_streak_badges() — writes 7/30/100/365 tiers to user_badges.
--   5. Three cron jobs (requires pg_cron):
--        - streaks_nightly_sweep: consume freeze / reset for users who
--          missed a day but never came back to log a session.
--        - streaks_at_risk_check: 8pm-local "ends at midnight!" notif.
--        - streaks_weekly_freeze_reset: Monday 00:00 UTC, wipe freeze state.
--   6. notifications type check extended for streak push types.
--   7. get_user_lifetime_stats rebuilt to surface persistent streak fields.
--   8. Backfill: compute current_streak/longest_streak from existing
--      reading_sessions so the rollout doesn't zero out veterans.

-- ========== (1) users.timezone ==========
alter table public.users
  add column if not exists timezone text not null default 'UTC';

-- ========== (2) user_streaks ==========
create table if not exists public.user_streaks (
  user_id uuid primary key references public.users(id) on delete cascade,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date,
  streak_freeze_used_at date,
  updated_at timestamptz not null default now()
);

alter table public.user_streaks enable row level security;

drop policy if exists "user_streaks readable to anyone authenticated" on public.user_streaks;
create policy "user_streaks readable to anyone authenticated"
  on public.user_streaks for select
  using (auth.role() = 'authenticated');
-- No insert/update policy — writes happen via SECURITY DEFINER triggers only.

-- ========== (3) notifications: streak types ==========
alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in (
    'book_finished',
    'props_received',
    'new_follower',
    'new_comment',
    'streak_at_risk',
    'streak_frozen'
  ));

-- ========== (4) Badge awards ==========
create or replace function public.award_streak_badges(p_user_id uuid, p_streak int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_streak >= 7 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_7', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 30 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_30', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 100 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_100', '1')
    on conflict do nothing;
  end if;
  if p_streak >= 365 then
    insert into public.user_badges (user_id, badge_type, badge_tier)
    values (p_user_id, 'streak_365', '1')
    on conflict do nothing;
  end if;
end;
$$;

-- ========== (5) Trigger: update_streak on session insert ==========
create or replace function public.update_streak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tz text;
  today_local date;
  yesterday_local date;
  row public.user_streaks%rowtype;
  new_streak int;
  new_last date;
  new_freeze date;
  new_longest int;
begin
  -- Imported sessions are a synthetic backfill of someone's library — they
  -- carry no real reading time and must not feed the streak engine. Guard
  -- explicitly so the intent is clear (the duration floor below would also
  -- reject them today, but only because the importer happens to write
  -- duration_minutes = 0).
  if coalesce(new.is_imported, false) then
    return new;
  end if;

  -- 5-minute floor prevents 1-minute "fake" sessions from gaming the streak.
  if new.duration_minutes is null or new.duration_minutes < 5 then
    return new;
  end if;

  select timezone into tz from public.users where id = new.user_id;
  tz := coalesce(nullif(tz, ''), 'UTC');

  today_local := (new.created_at at time zone tz)::date;
  yesterday_local := today_local - 1;

  select * into row from public.user_streaks where user_id = new.user_id;

  if not found then
    insert into public.user_streaks (user_id, current_streak, longest_streak, last_active_date)
    values (new.user_id, 1, 1, today_local);
    perform public.award_streak_badges(new.user_id, 1);
    return new;
  end if;

  new_freeze := row.streak_freeze_used_at;

  if row.last_active_date = today_local then
    -- Already counted today — multiple qualifying sessions in one day coalesce.
    return new;
  elsif row.last_active_date = yesterday_local then
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at = yesterday_local then
    -- Nightly cron already consumed the freeze to cover yesterday; today
    -- extends the streak.
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at is null then
    -- Came back a day late and nightly hasn't run yet — retroactively spend
    -- the freeze so the user isn't penalized.
    new_streak := row.current_streak + 1;
    new_last := today_local;
    new_freeze := yesterday_local;
  else
    -- Gap too wide or freeze already spent — fresh streak of 1.
    new_streak := 1;
    new_last := today_local;
  end if;

  new_longest := greatest(row.longest_streak, new_streak);

  update public.user_streaks
    set current_streak = new_streak,
        longest_streak = new_longest,
        last_active_date = new_last,
        streak_freeze_used_at = new_freeze,
        updated_at = now()
    where user_id = new.user_id;

  perform public.award_streak_badges(new.user_id, new_streak);

  return new;
end;
$$;

drop trigger if exists reading_session_streak_trigger on public.reading_sessions;
create trigger reading_session_streak_trigger
  after insert on public.reading_sessions
  for each row execute function public.update_streak();

-- ========== (6) Nightly sweep (runs hourly, filters to 2am local) ==========
-- Handles users who miss a day and never log a session — the trigger can't
-- cover that case because it only runs on session inserts.
create or replace function public.streaks_nightly_sweep()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  today_local date;
  yesterday_local date;
begin
  for r in
    select us.user_id, us.current_streak, us.last_active_date,
           us.streak_freeze_used_at, coalesce(u.timezone, 'UTC') as tz
    from public.user_streaks us
    join public.users u on u.id = us.user_id
    where us.current_streak > 0
      and extract(hour from (now() at time zone coalesce(u.timezone, 'UTC'))) = 2
  loop
    today_local := (now() at time zone r.tz)::date;
    yesterday_local := today_local - 1;

    -- Logged yesterday or today — nothing to do.
    if r.last_active_date is null or r.last_active_date >= yesterday_local then
      continue;
    end if;

    if r.streak_freeze_used_at is null then
      update public.user_streaks
        set streak_freeze_used_at = yesterday_local,
            updated_at = now()
        where user_id = r.user_id;
      insert into public.notifications (user_id, type, data)
      values (r.user_id, 'streak_frozen',
              jsonb_build_object('current_streak', r.current_streak));
    else
      update public.user_streaks
        set current_streak = 0,
            last_active_date = null,
            updated_at = now()
        where user_id = r.user_id;
    end if;
  end loop;
end;
$$;

-- ========== (7) 8pm-local "streak at risk" ==========
create or replace function public.streaks_at_risk_check()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  today_local date;
begin
  for r in
    select us.user_id, us.current_streak, us.last_active_date,
           us.streak_freeze_used_at, coalesce(u.timezone, 'UTC') as tz
    from public.user_streaks us
    join public.users u on u.id = us.user_id
    where us.current_streak >= 2
      -- Freeze already used this week; streak will reset if they miss today.
      and us.streak_freeze_used_at is not null
      and extract(hour from (now() at time zone coalesce(u.timezone, 'UTC'))) = 20
  loop
    today_local := (now() at time zone r.tz)::date;
    if r.last_active_date is null or r.last_active_date < today_local then
      -- Skip if we already notified for today (dedupe on same-day type+user).
      if not exists (
        select 1 from public.notifications n
        where n.user_id = r.user_id
          and n.type = 'streak_at_risk'
          and (n.created_at at time zone r.tz)::date = today_local
      ) then
        insert into public.notifications (user_id, type, data)
        values (r.user_id, 'streak_at_risk',
                jsonb_build_object('current_streak', r.current_streak));
      end if;
    end if;
  end loop;
end;
$$;

-- ========== (8) Weekly freeze reset ==========
create or replace function public.streaks_weekly_freeze_reset()
returns void
language sql
security definer
set search_path = public
as $$
  update public.user_streaks
    set streak_freeze_used_at = null,
        updated_at = now()
    where streak_freeze_used_at is not null;
$$;

-- ========== (9) Cron wiring ==========
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;

    perform cron.unschedule(jobname)
      from cron.job
      where jobname in ('streaks-nightly-sweep', 'streaks-at-risk', 'streaks-weekly-reset');

    perform cron.schedule(
      'streaks-nightly-sweep',
      '0 * * * *',
      $cmd$select public.streaks_nightly_sweep()$cmd$
    );
    perform cron.schedule(
      'streaks-at-risk',
      '0 * * * *',
      $cmd$select public.streaks_at_risk_check()$cmd$
    );
    perform cron.schedule(
      'streaks-weekly-reset',
      '0 0 * * 1',
      $cmd$select public.streaks_weekly_freeze_reset()$cmd$
    );
  end if;
end
$$;

-- ========== (10) Rebuild get_user_lifetime_stats ==========
-- Adds longest_streak, freeze_available, and freeze_used_at to the return
-- shape. current_streak now comes from user_streaks (persistent) instead of
-- being recomputed on every profile load.
drop function if exists public.get_user_lifetime_stats(uuid);
drop function if exists public.get_user_lifetime_stats(uuid, text);

create or replace function public.get_user_lifetime_stats(
  p_user_id uuid,
  p_tz text default 'UTC'
)
returns table (
  total_pages int,
  total_sessions int,
  books_finished int,
  current_streak int,
  longest_streak int,
  freeze_available boolean,
  freeze_used_at date,
  avg_weekly_pages int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz text := coalesce(nullif(p_tz, ''), 'UTC');
  week_count int;
  total int;
begin
  select coalesce(sum(pages_read), 0)::int,
         count(*)::int
    into total_pages, total_sessions
    from public.reading_sessions
   where user_id = p_user_id;

  select count(*)::int
    into books_finished
    from public.user_books
   where user_id = p_user_id and status = 'finished';

  select coalesce(us.current_streak, 0),
         coalesce(us.longest_streak, 0),
         us.streak_freeze_used_at is null,
         us.streak_freeze_used_at
    into current_streak, longest_streak, freeze_available, freeze_used_at
    from public.user_streaks us
    where us.user_id = p_user_id;

  -- No user_streaks row yet — freeze is available by default.
  if current_streak is null then
    current_streak := 0;
    longest_streak := 0;
    freeze_available := true;
    freeze_used_at := null;
  end if;

  select count(distinct date_trunc('week', created_at at time zone tz))::int,
         coalesce(sum(pages_read), 0)::int
    into week_count, total
    from public.reading_sessions
   where user_id = p_user_id;
  avg_weekly_pages := case when week_count > 0 then (total / week_count) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid, text) to authenticated;

-- ========== (11) Backfill from existing sessions ==========
-- Walk each user's qualifying distinct days; build per-user current_streak
-- (ending yesterday or today) and longest_streak. Timezone per user is
-- honored so PT users don't get shifted a day.
insert into public.user_streaks (user_id, current_streak, longest_streak, last_active_date)
with qualifying as (
  select rs.user_id,
         (rs.created_at at time zone coalesce(u.timezone, 'UTC'))::date as d
  from public.reading_sessions rs
  join public.users u on u.id = rs.user_id
  where rs.duration_minutes >= 5
  group by rs.user_id, d
),
numbered as (
  select user_id, d,
         row_number() over (partition by user_id order by d) as rn
  from qualifying
),
grouped as (
  select user_id, d, d - (rn::int) as grp
  from numbered
),
runs as (
  select user_id, grp,
         count(*)::int as len,
         min(d) as start_d,
         max(d) as end_d
  from grouped
  group by user_id, grp
),
per_user as (
  select r.user_id,
         max(r.len) as longest_streak,
         max(r.end_d) as last_d,
         -- Length of the most-recent run (the one ending on last_d).
         (
           select len from runs r2
           where r2.user_id = r.user_id
           order by end_d desc limit 1
         ) as last_run_len
  from runs r
  group by r.user_id
)
select pu.user_id,
       case
         when pu.last_d >= (now() at time zone coalesce(u.timezone, 'UTC'))::date - 1
              then pu.last_run_len
         else 0
       end as current_streak,
       pu.longest_streak,
       pu.last_d
from per_user pu
join public.users u on u.id = pu.user_id
on conflict (user_id) do nothing;
