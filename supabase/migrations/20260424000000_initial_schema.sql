-- PagePace initial schema
-- Run in order via Supabase CLI: `supabase db push`
-- or paste into the SQL editor at https://app.supabase.com/project/_/sql

-- ========== Extensions ==========
create extension if not exists "uuid-ossp";

-- ========== Users ==========
-- users.id mirrors auth.users.id so client inserts reference the authenticated user.
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  bio text,
  created_at timestamptz not null default now()
);

-- ========== Books (shared catalog) ==========
create table if not exists public.books (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  author text not null,
  total_pages int,
  cover_url text,
  isbn text,
  genres text[] default '{}',
  open_library_key text,
  created_at timestamptz not null default now()
);

create index if not exists books_title_idx on public.books (title);
create index if not exists books_isbn_idx on public.books (isbn);
create index if not exists books_open_library_key_idx on public.books (open_library_key);

-- ========== User's book shelf ==========
create table if not exists public.user_books (
  user_id uuid not null references public.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  status text not null check (status in ('reading','finished','want_to_read','abandoned')),
  current_page int not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  total_time_minutes int not null default 0,
  average_pace numeric,
  created_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

-- ========== Reading sessions (core activity) ==========
create table if not exists public.reading_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  start_page int,
  end_page int,
  pages_read int generated always as (
    case when start_page is not null and end_page is not null
      then end_page - start_page else null end
  ) stored,
  duration_minutes int not null,
  listening_minutes int,
  pages_per_hour numeric generated always as (
    case when duration_minutes > 0 and start_page is not null and end_page is not null
      then (end_page - start_page)::numeric / (duration_minutes / 60.0)
      else null end
  ) stored,
  format text check (format in ('paperback','hardcover','kindle','audiobook','pdf')),
  note text,
  rating int check (rating between 1 and 5),
  is_live boolean not null default false,
  client_id text unique, -- idempotency key for offline sync
  created_at timestamptz not null default now()
);

-- ========== Social: follows ==========
create table if not exists public.follows (
  follower_id uuid not null references public.users(id) on delete cascade,
  following_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ========== Social: props ==========
create table if not exists public.props (
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, session_id)
);

-- ========== Social: comments ==========
create table if not exists public.comments (
  id uuid primary key default uuid_generate_v4(),
  session_id uuid not null references public.reading_sessions(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  body text not null,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ========== Challenges ==========
create table if not exists public.challenges (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  description text,
  type text not null check (type in ('pages_total','books_completed','streak_days','pace_target','genre_variety')),
  target_value int not null,
  start_date timestamptz not null,
  end_date timestamptz not null,
  creator_id uuid references public.users(id) on delete set null,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.challenge_participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  current_progress int not null default 0,
  completed boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

-- ========== Badges ==========
create table if not exists public.user_badges (
  user_id uuid not null references public.users(id) on delete cascade,
  badge_type text not null,
  badge_tier text,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_type, badge_tier)
);
