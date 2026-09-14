-- Row Level Security
-- Rule of thumb: reads are public (social feed), writes are gated to the authenticated owner.

-- ========== users ==========
alter table public.users enable row level security;

create policy "users readable by anyone"
  on public.users for select using (true);

create policy "users insert own row"
  on public.users for insert with check (auth.uid() = id);

create policy "users update own row"
  on public.users for update using (auth.uid() = id) with check (auth.uid() = id);

-- ========== books ==========
alter table public.books enable row level security;

create policy "books readable by anyone"
  on public.books for select using (true);

create policy "authenticated users can insert books"
  on public.books for insert to authenticated with check (true);

-- ========== user_books ==========
alter table public.user_books enable row level security;

create policy "user_books readable by anyone"
  on public.user_books for select using (true);

create policy "user_books write own"
  on public.user_books for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== reading_sessions ==========
alter table public.reading_sessions enable row level security;

create policy "sessions readable by anyone"
  on public.reading_sessions for select using (true);

create policy "sessions write own"
  on public.reading_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== follows ==========
alter table public.follows enable row level security;

create policy "follows readable by anyone"
  on public.follows for select using (true);

create policy "follows insert own"
  on public.follows for insert with check (auth.uid() = follower_id);

create policy "follows delete own"
  on public.follows for delete using (auth.uid() = follower_id);

-- ========== props ==========
alter table public.props enable row level security;

create policy "props readable by anyone"
  on public.props for select using (true);

create policy "props write own"
  on public.props for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== comments ==========
alter table public.comments enable row level security;

create policy "comments readable by anyone"
  on public.comments for select using (true);

create policy "comments write own"
  on public.comments for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== challenges ==========
alter table public.challenges enable row level security;

create policy "public challenges readable"
  on public.challenges for select
  using (is_public or creator_id = auth.uid());

create policy "challenges insert own"
  on public.challenges for insert
  with check (auth.uid() = creator_id);

create policy "challenges update own"
  on public.challenges for update
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

-- ========== challenge_participants ==========
alter table public.challenge_participants enable row level security;

create policy "participants readable by anyone"
  on public.challenge_participants for select using (true);

create policy "participants write own"
  on public.challenge_participants for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ========== user_badges ==========
alter table public.user_badges enable row level security;

create policy "badges readable by anyone"
  on public.user_badges for select using (true);

create policy "badges insert own"
  on public.user_badges for insert
  with check (auth.uid() = user_id);
