-- Hot-path indexes

-- Feed and user timeline: "get my recent sessions" / "sessions by a friend"
create index if not exists reading_sessions_user_created_idx
  on public.reading_sessions (user_id, created_at desc);

-- Book leaderboards: "sessions for book X ranked by pace"
create index if not exists reading_sessions_book_idx
  on public.reading_sessions (book_id);

create index if not exists reading_sessions_book_pace_idx
  on public.reading_sessions (book_id, pages_per_hour desc)
  where pages_per_hour is not null;

-- Follows: "who do I follow" is hit on every feed load
create index if not exists follows_follower_idx on public.follows (follower_id);
create index if not exists follows_following_idx on public.follows (following_id);

-- Props / comments counts per session
create index if not exists props_session_idx on public.props (session_id);
create index if not exists comments_session_idx on public.comments (session_id, created_at);

-- Challenges
create index if not exists challenge_participants_user_idx
  on public.challenge_participants (user_id);
