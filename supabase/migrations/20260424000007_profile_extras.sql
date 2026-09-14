-- Profile extras for bio, weekly goal, and onboarding gate.
alter table public.users
  add column if not exists bio text,
  add column if not exists weekly_goal_pages int,
  add column if not exists onboarded_at timestamptz;

-- Lifetime stats rollup so the profile header doesn't have to scan sessions.
create or replace function public.get_user_lifetime_stats(p_user_id uuid)
returns table (
  total_pages int,
  total_sessions int,
  books_finished int,
  current_streak int,
  avg_weekly_pages int
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  last_date date;
  streak int := 0;
  cursor_date date := current_date;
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

  -- Current streak: count back from today while each date has >=1 session.
  for last_date in
    select distinct (created_at at time zone 'UTC')::date as d
      from public.reading_sessions
     where user_id = p_user_id
     order by d desc
  loop
    if last_date = cursor_date or last_date = cursor_date - 1 then
      streak := streak + 1;
      cursor_date := last_date - 1;
    else
      exit;
    end if;
  end loop;
  current_streak := streak;

  -- Avg weekly pages over the weeks the user has actually read (ignore dry weeks).
  select count(distinct date_trunc('week', created_at))::int,
         coalesce(sum(pages_read), 0)::int
    into week_count, total
    from public.reading_sessions
   where user_id = p_user_id;
  avg_weekly_pages := case when week_count > 0 then (total / week_count) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid) to authenticated;

-- Followers/following list helpers (with profile join).
create or replace function public.get_followers(p_user_id uuid, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio
    from public.follows f
    join public.users u on u.id = f.follower_id
   where f.following_id = p_user_id
   order by f.created_at desc
   limit p_limit offset p_offset;
$$;

create or replace function public.get_following(p_user_id uuid, p_limit int default 50, p_offset int default 0)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio
    from public.follows f
    join public.users u on u.id = f.following_id
   where f.follower_id = p_user_id
   order by f.created_at desc
   limit p_limit offset p_offset;
$$;

grant execute on function public.get_followers(uuid, int, int) to authenticated;
grant execute on function public.get_following(uuid, int, int) to authenticated;

-- Suggested follows: most-active readers this month that viewer isn't following yet.
create or replace function public.get_suggested_follows(p_user_id uuid, p_limit int default 10)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  pages_this_month int
)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, u.username, u.display_name, u.avatar_url, u.bio,
         coalesce(sum(s.pages_read), 0)::int as pages_this_month
    from public.users u
    left join public.reading_sessions s
           on s.user_id = u.id
          and s.created_at >= date_trunc('month', now())
   where u.id <> p_user_id
     and u.id not in (
       select following_id from public.follows where follower_id = p_user_id
     )
   group by u.id
   order by pages_this_month desc, u.created_at desc nulls last
   limit p_limit;
$$;

grant execute on function public.get_suggested_follows(uuid, int) to authenticated;

-- Leaderboard: friends (follows + self) ranked by pages in a window.
create or replace function public.get_leaderboard(
  p_user_id uuid,
  p_days int default 7,
  p_limit int default 50
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  pages int,
  sessions int,
  rank int
)
language sql
stable
security definer
set search_path = public
as $$
  with friend_ids as (
    select p_user_id as id
    union
    select following_id as id from public.follows where follower_id = p_user_id
  ),
  agg as (
    select u.id, u.username, u.display_name, u.avatar_url,
           coalesce(sum(s.pages_read), 0)::int as pages,
           coalesce(count(s.id), 0)::int as sessions
      from friend_ids f
      join public.users u on u.id = f.id
      left join public.reading_sessions s
             on s.user_id = u.id
            and s.created_at >= now() - (p_days || ' days')::interval
     group by u.id
  )
  select a.id, a.username, a.display_name, a.avatar_url,
         a.pages, a.sessions,
         (rank() over (order by a.pages desc))::int as rank
    from agg a
   order by pages desc, sessions desc
   limit p_limit;
$$;

grant execute on function public.get_leaderboard(uuid, int, int) to authenticated;
