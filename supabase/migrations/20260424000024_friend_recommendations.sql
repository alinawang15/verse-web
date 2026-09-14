-- Friend recommendations: surface readers to discover without typing.
--
-- Returns up to p_limit users not yet followed by p_user_id (and not p_user_id
-- themselves), each tagged with a `reason`:
--   'mutual'  — followed by at least one person p_user_id already follows
--   'active'  — top reader by pages this month
--   'new'     — recently joined (created in the last 30 days)
--
-- We rank by reason priority (mutual > active > new) then by activity, so the
-- most relevant suggestions show first. The `mutual_count` and
-- `pages_this_month` columns let the UI render contextual subtitles like
-- "Followed by 3 people you follow" or "1,240 pages this month".

create or replace function public.get_friend_recommendations(
  p_user_id uuid,
  p_limit int default 20
)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  reason text,
  mutual_count int,
  pages_this_month int,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with my_follows as (
    select following_id from public.follows where follower_id = p_user_id
  ),
  candidates as (
    select u.id, u.username, u.display_name, u.avatar_url, u.bio, u.created_at
      from public.users u
     where u.id <> p_user_id
       and u.id not in (select following_id from my_follows)
  ),
  mutuals as (
    -- People followed by anyone p_user_id follows
    select f.following_id as id, count(distinct f.follower_id)::int as mutual_count
      from public.follows f
     where f.follower_id in (select following_id from my_follows)
       and f.following_id <> p_user_id
       and f.following_id not in (select following_id from my_follows)
     group by f.following_id
  ),
  monthly as (
    select s.user_id as id, sum(s.pages_read)::int as pages_this_month
      from public.reading_sessions s
     where s.created_at >= date_trunc('month', now())
     group by s.user_id
  )
  select c.id, c.username, c.display_name, c.avatar_url, c.bio,
         case
           when m.mutual_count is not null and m.mutual_count > 0 then 'mutual'
           when coalesce(mo.pages_this_month, 0) > 0 then 'active'
           when c.created_at >= now() - interval '30 days' then 'new'
           else 'active'
         end as reason,
         coalesce(m.mutual_count, 0) as mutual_count,
         coalesce(mo.pages_this_month, 0) as pages_this_month,
         c.created_at
    from candidates c
    left join mutuals m on m.id = c.id
    left join monthly mo on mo.id = c.id
   order by
     case
       when m.mutual_count is not null and m.mutual_count > 0 then 0
       when coalesce(mo.pages_this_month, 0) > 0 then 1
       when c.created_at >= now() - interval '30 days' then 2
       else 3
     end,
     coalesce(m.mutual_count, 0) desc,
     coalesce(mo.pages_this_month, 0) desc,
     c.created_at desc nulls last
   limit p_limit;
$$;

grant execute on function public.get_friend_recommendations(uuid, int) to authenticated;

notify pgrst, 'reload schema';
