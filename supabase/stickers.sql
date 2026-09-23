-- Reader's Almanac sticker collection. Run once in the Supabase SQL Editor.
-- Stores which stickers each user has pulled and how many of each.
-- Collections are readable by anyone (they show on profiles). Writes happen only
-- through the pull_sticker() RPC, which draws the sticker server-side.

create table if not exists public.user_stickers (
  user_id uuid not null references public.users(id) on delete cascade,
  sticker_id int not null check (sticker_id between 1 and 16),
  count int not null default 1,
  first_pulled_at timestamptz not null default now(),
  last_pulled_at timestamptz not null default now(),
  primary key (user_id, sticker_id)
);

create index if not exists user_stickers_user_idx on public.user_stickers (user_id);

alter table public.user_stickers enable row level security;

drop policy if exists "user_stickers readable by anyone" on public.user_stickers;
create policy "user_stickers readable by anyone"
  on public.user_stickers for select using (true);

-- Clients never write this table directly: a user could otherwise insert any
-- sticker or set any count. All writes go through pull_sticker() below.
drop policy if exists "user_stickers insert own" on public.user_stickers;
drop policy if exists "user_stickers update own" on public.user_stickers;

-- One pull per session feed event, so a pack can't be re-rolled by reopening
-- the share sheet or calling the RPC in a loop.
create table if not exists public.sticker_pulls (
  feed_event_id uuid primary key references public.feed_events(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  sticker_id int not null check (sticker_id between 1 and 16),
  pulled_at timestamptz not null default now()
);

alter table public.sticker_pulls enable row level security;

drop policy if exists "sticker_pulls readable by owner" on public.sticker_pulls;
create policy "sticker_pulls readable by owner"
  on public.sticker_pulls for select using (auth.uid() = user_id);

-- The old RPC trusted a client-chosen sticker id.
drop function if exists public.record_sticker_pull(int);

-- Server-side draw for the pack attached to one of the caller's own session
-- events. Odds are tilted by that session's verses and the caller's current
-- streak; the weights MUST stay in sync with pullWeights() in lib/stickers.ts,
-- which the share sheet uses to display odds. Idempotent: pulling the same
-- event again returns the sticker already drawn for it.
create or replace function public.pull_sticker(p_feed_event_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_raw_verses text;
  v_verses numeric := 0;
  v_streak int := 0;
  v_rare_boost numeric;
  v_top_boost numeric;
  v_w_rare numeric;
  v_w_legendary numeric;
  v_w_secret numeric;
  v_rest numeric;
  v_r numeric;
  v_lo int;
  v_hi int;
  v_sticker int;
  v_existing int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select fe.metadata->>'verses' into v_raw_verses
  from public.feed_events fe
  where fe.id = p_feed_event_id
    and fe.user_id = v_uid
    and fe.event_type = 'session';
  if not found then
    raise exception 'session event not found';
  end if;

  select sp.sticker_id into v_existing
  from public.sticker_pulls sp
  where sp.feed_event_id = p_feed_event_id;
  if found then
    return v_existing;
  end if;

  if v_raw_verses ~ '^[0-9]+(\.[0-9]+)?$' then
    v_verses := round(v_raw_verses::numeric);
  end if;
  select coalesce(us.current_streak, 0) into v_streak
  from public.user_streaks us
  where us.user_id = v_uid;
  v_streak := coalesce(v_streak, 0);

  -- Base tier weights: common 520, uncommon 300, rare 130, legendary 25,
  -- secret 1 (total 976). Boosted rare mass is taken from common/uncommon
  -- proportionally, so the total stays 976.
  v_rare_boost := 1 + least(v_verses / 25.0, 6) * 0.04
                    + case when v_streak >= 7 then 0.06 else 0 end;
  v_top_boost := 1 + (v_rare_boost - 1) * 0.35;
  v_w_rare := 130 * v_rare_boost;
  v_w_legendary := 25 * v_top_boost;
  v_w_secret := 1 * v_top_boost;
  v_rest := 976 - (v_w_rare + v_w_legendary + v_w_secret);

  v_r := random()::numeric * 976;
  if v_r <= v_rest * 520 / 820 then
    v_lo := 1;  v_hi := 5;    -- common
  elsif v_r <= v_rest then
    v_lo := 6;  v_hi := 9;    -- uncommon
  elsif v_r <= v_rest + v_w_rare then
    v_lo := 10; v_hi := 13;   -- rare
  elsif v_r <= v_rest + v_w_rare + v_w_legendary then
    v_lo := 14; v_hi := 15;   -- legendary
  else
    v_lo := 16; v_hi := 16;   -- secret
  end if;
  v_sticker := v_lo + floor(random() * (v_hi - v_lo + 1))::int;

  -- A concurrent call for the same event loses the insert and returns the
  -- winner's sticker instead of counting a second pull.
  insert into public.sticker_pulls (feed_event_id, user_id, sticker_id)
  values (p_feed_event_id, v_uid, v_sticker)
  on conflict (feed_event_id) do nothing;
  if not found then
    select sp.sticker_id into v_existing
    from public.sticker_pulls sp
    where sp.feed_event_id = p_feed_event_id;
    return v_existing;
  end if;

  insert into public.user_stickers (user_id, sticker_id, count)
  values (v_uid, v_sticker, 1)
  on conflict (user_id, sticker_id)
  do update set count = public.user_stickers.count + 1, last_pulled_at = now();

  return v_sticker;
end;
$$;

revoke execute on function public.pull_sticker(uuid) from public, anon;
grant execute on function public.pull_sticker(uuid) to authenticated;

notify pgrst, 'reload schema';
