-- Extend feed_events metadata with verses + verses_per_hour so session cards
-- can render the standardized unit without a second query. Session triggers
-- write verses before the feed-emit trigger runs, so `new.verses` is
-- available here.

create or replace function public.emit_session_feed_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bk public.books%rowtype;
  progress_pct int;
begin
  select * into bk from public.books where id = new.book_id;

  if bk.total_pages is not null and bk.total_pages > 0 and new.end_page is not null then
    progress_pct := round((new.end_page::numeric / bk.total_pages) * 100)::int;
  else
    progress_pct := null;
  end if;

  -- Dedup: "started reading" + "first session" in the same sitting reads as
  -- two redundant cards. Drop the start; the session is more informative.
  delete from public.feed_events
    where event_type = 'book_started'
      and user_id = new.user_id
      and book_id = new.book_id
      and created_at > now() - interval '5 minutes';

  insert into public.feed_events (
    user_id, event_type, session_id, book_id, metadata, created_at
  )
  values (
    new.user_id,
    'session',
    new.id,
    new.book_id,
    jsonb_build_object(
      'pages_read',        new.pages_read,
      'duration_minutes',  new.duration_minutes,
      'listening_minutes', new.listening_minutes,
      'pages_per_hour',    new.pages_per_hour,
      'verses',            new.verses,
      'verses_per_hour',   new.verses_per_hour,
      'start_page',        new.start_page,
      'end_page',          new.end_page,
      'format',            new.format,
      'note',              new.note,
      'rating',            new.rating,
      'is_live',           new.is_live,
      'is_estimated',      coalesce(new.is_estimated, false),
      'book_title',        bk.title,
      'book_author',       bk.author,
      'book_cover_url',    bk.cover_url,
      'book_total_pages',  bk.total_pages,
      'book_progress_pct', progress_pct,
      'is_completion', (
        bk.total_pages is not null
        and new.end_page is not null
        and new.end_page >= bk.total_pages
      )
    ),
    new.created_at
  );

  return new;
end;
$$;

-- Leaderboard ranks by verses (edition-neutral unit). Pages are still
-- returned for any consumer that wants to show them. Imported sessions are
-- excluded — they'd give Goodreads migrators an unfair head-start.
drop function if exists public.get_leaderboard(uuid, int, int);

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
  verses numeric,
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
           coalesce(round(sum(s.verses)::numeric, 1), 0) as verses,
           coalesce(count(s.id), 0)::int as sessions
      from friend_ids f
      join public.users u on u.id = f.id
      left join public.reading_sessions s
             on s.user_id = u.id
            and s.created_at >= now() - (p_days || ' days')::interval
            and coalesce(s.is_imported, false) = false
     group by u.id
  )
  select a.id, a.username, a.display_name, a.avatar_url,
         a.pages, a.verses, a.sessions,
         (rank() over (order by a.verses desc, a.pages desc))::int as rank
    from agg a
   order by verses desc, pages desc, sessions desc
   limit p_limit;
$$;

grant execute on function public.get_leaderboard(uuid, int, int) to authenticated;

-- Backfill verses onto existing session feed_events (after the verses
-- backfill migration has populated reading_sessions.verses).
update public.feed_events fe
set metadata = fe.metadata
  || jsonb_build_object(
       'verses',          rs.verses,
       'verses_per_hour', rs.verses_per_hour
     )
from public.reading_sessions rs
where fe.event_type = 'session'
  and fe.session_id = rs.id
  and (fe.metadata->>'verses') is null
  and rs.verses is not null;
