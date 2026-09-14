-- Feedback table. Run once in the Supabase SQL Editor (idempotent).
-- Stores in-app feedback submissions. Users can insert and read their own rows.

create table if not exists public.feedback (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.users(id) on delete set null,
  category text,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists feedback_created_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;

drop policy if exists "feedback insert own" on public.feedback;
create policy "feedback insert own"
  on public.feedback for insert
  with check (auth.uid() = user_id);

drop policy if exists "feedback readable by owner" on public.feedback;
create policy "feedback readable by owner"
  on public.feedback for select
  using (auth.uid() = user_id);

notify pgrst, 'reload schema';
