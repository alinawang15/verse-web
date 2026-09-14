-- ============================================================================
-- Post-session reflections
--
-- After a reading session, the app may surface a single AI-generated question
-- about the book at the user's current progress. The user's typed response
-- becomes feed content (rendered inside the existing session card, not as a
-- new feed_event).
--
-- Tables:
--   reflection_questions   — pool of questions, AI-generated or seeded fallback
--   user_seen_questions    — join table to avoid re-showing the same question
--   reflections            — the user's response (1:1 with a session)
--
-- Frequency / dedupe state lives on:
--   users.reflection_skip_count, users.reflection_cooloff_until
--   user_books.last_reflection_shown_at
-- ============================================================================

-- ---------- reflection_questions ----------------------------------------------

create table if not exists public.reflection_questions (
  id uuid primary key default uuid_generate_v4(),
  -- nullable: fallback questions (seeded below) apply to any book.
  book_id uuid references public.books(id) on delete cascade,
  -- '0-15' | '15-40' | '40-70' | '70-90' | '90-100'
  progress_bucket text not null check (
    progress_bucket in ('0-15', '15-40', '40-70', '70-90', '90-100')
  ),
  question_text text not null check (length(question_text) between 8 and 240),
  -- 'fallback' (seeded) | 'ai' (claude-generated and cached)
  source text not null default 'ai' check (source in ('fallback', 'ai')),
  created_at timestamptz not null default now()
);

create index if not exists reflection_questions_book_bucket_idx
  on public.reflection_questions (book_id, progress_bucket);
create index if not exists reflection_questions_fallback_bucket_idx
  on public.reflection_questions (progress_bucket)
  where book_id is null;

alter table public.reflection_questions enable row level security;

drop policy if exists "reflection_questions readable to all" on public.reflection_questions;
create policy "reflection_questions readable to all"
  on public.reflection_questions for select using (true);

-- Insert is service-role only via the edge function. No client policy.

-- ---------- user_seen_questions -----------------------------------------------

create table if not exists public.user_seen_questions (
  user_id uuid not null references public.users(id) on delete cascade,
  question_id uuid not null references public.reflection_questions(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index if not exists user_seen_questions_user_idx
  on public.user_seen_questions (user_id);

alter table public.user_seen_questions enable row level security;

drop policy if exists "user_seen_questions self read" on public.user_seen_questions;
create policy "user_seen_questions self read"
  on public.user_seen_questions for select using (user_id = auth.uid());

drop policy if exists "user_seen_questions self write" on public.user_seen_questions;
create policy "user_seen_questions self write"
  on public.user_seen_questions for insert with check (user_id = auth.uid());

-- ---------- reflections -------------------------------------------------------

create table if not exists public.reflections (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  question_id uuid references public.reflection_questions(id) on delete set null,
  -- Denormalized so the question text survives if reflection_questions is
  -- pruned and so feed cards don't need a join.
  question_text text not null,
  response_text text not null check (
    length(trim(response_text)) between 1 and 280
  ),
  progress_percentage int check (progress_percentage between 0 and 100),
  created_at timestamptz not null default now(),
  unique (session_id)
);

create index if not exists reflections_user_created_idx
  on public.reflections (user_id, created_at desc);
create index if not exists reflections_book_created_idx
  on public.reflections (book_id, created_at desc);
create index if not exists reflections_session_idx
  on public.reflections (session_id);

alter table public.reflections enable row level security;

-- Same visibility model as feed_events / sessions: self + people who follow you.
drop policy if exists "reflections readable to self or follower" on public.reflections;
create policy "reflections readable to self or follower"
  on public.reflections for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = reflections.user_id
    )
  );

drop policy if exists "reflections writable to self" on public.reflections;
create policy "reflections writable to self"
  on public.reflections for insert with check (user_id = auth.uid());

drop policy if exists "reflections deletable by self" on public.reflections;
create policy "reflections deletable by self"
  on public.reflections for delete using (user_id = auth.uid());

-- No update policy: reflections are immutable once submitted.

-- ---------- columns on users / user_books -------------------------------------

alter table public.users
  add column if not exists reflection_skip_count int not null default 0,
  add column if not exists reflection_cooloff_until timestamptz;

alter table public.user_books
  add column if not exists last_reflection_shown_at timestamptz;

-- ---------- helpers -----------------------------------------------------------

-- Returns the progress bucket label for a percentage.
create or replace function public.reflection_bucket(p_pct numeric)
returns text
language sql
immutable
as $$
  select case
    when p_pct is null then '0-15'
    when p_pct < 15 then '0-15'
    when p_pct < 40 then '15-40'
    when p_pct < 70 then '40-70'
    when p_pct < 90 then '70-90'
    else '90-100'
  end;
$$;

-- Pull a reflection question the user hasn't seen yet for a given book +
-- bucket. Prefers book-specific questions; falls back to generic fallback
-- questions in the same bucket. Returns zero rows if everything's been seen
-- (caller should then ask the edge function to generate a new one).
drop function if exists public.next_reflection_question(uuid, uuid, text);
create or replace function public.next_reflection_question(
  p_user_id uuid,
  p_book_id uuid,
  p_bucket text
) returns table (
  id uuid,
  book_id uuid,
  progress_bucket text,
  question_text text,
  source text
)
language sql
security invoker
stable
as $$
  with seen as (
    select question_id from public.user_seen_questions where user_id = p_user_id
  )
  select q.id, q.book_id, q.progress_bucket, q.question_text, q.source
    from public.reflection_questions q
   where q.progress_bucket = p_bucket
     and q.id not in (select question_id from seen)
     and (q.book_id = p_book_id or q.book_id is null)
   order by
     -- Prefer book-specific over generic, and AI-generated over seeded.
     (q.book_id is null) asc,
     (q.source = 'fallback') asc,
     random()
   limit 1;
$$;

grant execute on function public.next_reflection_question(uuid, uuid, text) to authenticated;
grant execute on function public.reflection_bucket(numeric) to authenticated;

-- ---------- seed fallback questions -------------------------------------------
-- 4 per progress bucket × 5 buckets = 20 generic fallbacks. Phrased to avoid
-- assumptions about plot: open-ended prompts about the reader's experience.

-- Idempotent re-seed: clear the generic fallbacks first so re-running this
-- script doesn't accumulate duplicate rows (they have no natural unique key).
delete from public.reflection_questions where source = 'fallback' and book_id is null;

insert into public.reflection_questions (book_id, progress_bucket, question_text, source)
values
  -- 0-15: just starting
  (null, '0-15', 'What pulled you into picking this book up?', 'fallback'),
  (null, '0-15', 'What''s your first impression of the writing?', 'fallback'),
  (null, '0-15', 'Which character or voice has caught your attention so far?', 'fallback'),
  (null, '0-15', 'What are you hoping this book will give you?', 'fallback'),
  -- 15-40: settling in
  (null, '15-40', 'What''s a line or moment you''ve underlined (or wanted to)?', 'fallback'),
  (null, '15-40', 'How does this book make you feel while you''re reading it?', 'fallback'),
  (null, '15-40', 'Is the book what you expected it would be?', 'fallback'),
  (null, '15-40', 'What question is the book starting to ask you?', 'fallback'),
  -- 40-70: middle
  (null, '40-70', 'What''s sticking with you between reading sessions?', 'fallback'),
  (null, '40-70', 'Which character do you understand more than you did at the start?', 'fallback'),
  (null, '40-70', 'What''s a passage you''d read to a friend right now?', 'fallback'),
  (null, '40-70', 'How is your view of the story changing?', 'fallback'),
  -- 70-90: heading toward the end
  (null, '70-90', 'What do you most want to know before this book ends?', 'fallback'),
  (null, '70-90', 'Which choice or moment feels like it''s been earned?', 'fallback'),
  (null, '70-90', 'What''s a quiet detail you don''t want to forget?', 'fallback'),
  (null, '70-90', 'Where do you hope the ending lands?', 'fallback'),
  -- 90-100: finishing
  (null, '90-100', 'How did this book leave you?', 'fallback'),
  (null, '90-100', 'What''s the one thing you''ll carry with you from this read?', 'fallback'),
  (null, '90-100', 'Who comes to mind that you want to share this book with?', 'fallback'),
  (null, '90-100', 'What''s a sentence you''d use to describe this book to someone who hasn''t read it?', 'fallback')
on conflict do nothing;

notify pgrst, 'reload schema';
