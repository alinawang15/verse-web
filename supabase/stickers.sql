-- Reader's Almanac sticker collection. Run once in the Supabase SQL Editor.
-- Stores which stickers each user has pulled and how many of each.
-- Collections are readable by anyone (they show on profiles); writes are owner-only.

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

drop policy if exists "user_stickers insert own" on public.user_stickers;
create policy "user_stickers insert own"
  on public.user_stickers for insert with check (auth.uid() = user_id);

drop policy if exists "user_stickers update own" on public.user_stickers;
create policy "user_stickers update own"
  on public.user_stickers for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Atomic pull: insert the sticker, or increment its count if already owned.
create or replace function public.record_sticker_pull(p_sticker_id int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.user_stickers (user_id, sticker_id, count)
  values (auth.uid(), p_sticker_id, 1)
  on conflict (user_id, sticker_id)
  do update set count = public.user_stickers.count + 1, last_pulled_at = now();
end;
$$;

grant execute on function public.record_sticker_pull(int) to authenticated;

notify pgrst, 'reload schema';
