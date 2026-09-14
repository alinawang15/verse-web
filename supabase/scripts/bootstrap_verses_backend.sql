-- ============================================================================
-- Verses backend — one-shot bootstrap.
-- ============================================================================
-- Paste this entire file into the Supabase SQL editor and run it ONCE against
-- your hosted database. It is fully idempotent — it can be re-run safely if
-- something fails mid-way, and any partial prior state from migrations 14–18
-- will converge to the correct final shape.
--
-- After this runs, the in-app Admin panel (/admin) can invoke the two RPCs
-- installed at the bottom of this file to:
--   * refresh_verses_backend()           — recompute all session verses
--   * admin_reset_user_data(username)    — wipe a user's reading history
-- The RPCs are gated to alinawangxuan15@gmail.com (see `is_admin()`).
--
-- Order:
--   (A) schema (books / reading_sessions / user_books columns)
--   (B) compute_session_verses + trigger (BEFORE INSERT on sessions)
--   (C) recalc_book_verses + trigger (AFTER UPDATE on books.words_per_physical_page)
--   (D) backfill_session_verses RPC
--   (E) updated stats / pace / feed / leaderboard RPCs
--   (F) admin RPCs
--   (G) one-shot repair: recompute all existing rows, fill missing feed_events,
--        sweep orphan feed_events.
-- ============================================================================

-- ===== (A) Schema =========================================================

-- Profile extras (migration 7) — bio, weekly goal, onboarding completion stamp.
-- Guarded so the bootstrap works even when that migration never ran against
-- this DB (which is exactly the symptom that surfaced as "Could not find the
-- 'weekly_goal_pages' column of 'users' in the schema cache").
alter table public.users
  add column if not exists bio text,
  add column if not exists weekly_goal_pages int,
  add column if not exists onboarded_at timestamptz;

-- Goodreads import bookkeeping so we can de-dupe when a user re-imports or
-- hits the same book via CSV + manual search.
alter table public.user_books
  add column if not exists goodreads_book_id text,
  add column if not exists imported_at timestamptz,
  add column if not exists import_source text;

create index if not exists user_books_goodreads_id_idx
  on public.user_books (user_id, goodreads_book_id)
  where goodreads_book_id is not null;

-- Tell PostgREST to reload the schema cache so the client sees new columns
-- right after this bootstrap runs (no restart required).
notify pgrst, 'reload schema';

-- Legacy columns that later migrations (9, 10, 13) added. If you've been
-- running an older snapshot of the DB, they may be missing — guard every one
-- so the bootstrap doesn't fail on a fresh-ish DB.
alter table public.reading_sessions
  add column if not exists is_imported boolean not null default false,
  add column if not exists is_estimated boolean not null default false,
  add column if not exists estimated_end_page int,
  add column if not exists user_adjusted boolean,
  add column if not exists client_id text;

create index if not exists reading_sessions_user_not_imported_idx
  on public.reading_sessions (user_id, created_at desc)
  where is_imported = false;

-- Legacy tables that later migrations (11, 12) added. These must exist for
-- the rest of the bootstrap (feed_events emitter + streak reset in the
-- admin reset RPC).
create table if not exists public.feed_events (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  event_type text not null check (event_type in (
    'session', 'book_started', 'book_finished', 'streak_milestone'
  )),
  session_id uuid references public.reading_sessions(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  metadata jsonb not null default '{}',
  props_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists feed_events_user_created_idx
  on public.feed_events (user_id, created_at desc);
create index if not exists feed_events_created_idx
  on public.feed_events (created_at desc);

alter table public.feed_events enable row level security;

drop policy if exists "feed_events readable to follower or self" on public.feed_events;
create policy "feed_events readable to follower or self"
  on public.feed_events for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = feed_events.user_id
    )
  );

create table if not exists public.user_streaks (
  user_id uuid primary key references public.users(id) on delete cascade,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_session_date date,
  updated_at timestamptz not null default now()
);

alter table public.books
  add column if not exists estimated_word_count int,
  add column if not exists standardized_pages int,
  add column if not exists word_count_source text,
  add column if not exists words_per_physical_page numeric;

-- CHECK constraint for word_count_source — drop and re-add so we don't
-- conflict with any earlier definition.
alter table public.books drop constraint if exists books_word_count_source_check;
alter table public.books
  add constraint books_word_count_source_check check (
    word_count_source is null or word_count_source in (
      'api_google',
      'api_openlibrary',
      'calculated_from_pages',
      'user_provided',
      'community_average'
    )
  );

create index if not exists books_missing_word_count_idx
  on public.books (id)
  where estimated_word_count is null;

alter table public.reading_sessions
  add column if not exists verses numeric,
  add column if not exists verses_per_hour numeric;

alter table public.user_books
  add column if not exists current_verse numeric not null default 0;

-- ===== (B) compute_session_verses =========================================
--
-- Reads start_page/end_page directly (NOT the generated `pages_read` column,
-- which is NULL during BEFORE triggers — this was the original bug).

create or replace function public.compute_session_verses()
returns trigger
language plpgsql
as $$
declare
  wpp numeric;
  pages numeric;
begin
  if new.start_page is not null and new.end_page is not null then
    pages := (new.end_page - new.start_page)::numeric;
  else
    pages := null;
  end if;

  if pages is not null and pages > 0 then
    select coalesce(words_per_physical_page, 250)
      into wpp
    from public.books
    where id = new.book_id;
    if wpp is null then wpp := 250; end if;

    new.verses := round(((pages * wpp) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := null;
    end if;
  elsif new.listening_minutes is not null and new.listening_minutes > 0 then
    new.verses := round(((new.listening_minutes::numeric * 150) / 250)::numeric, 1);
    if new.duration_minutes is not null and new.duration_minutes > 0 then
      new.verses_per_hour := round(
        (new.verses / (new.duration_minutes / 60.0))::numeric, 1
      );
    else
      new.verses_per_hour := round(
        (new.verses / (new.listening_minutes / 60.0))::numeric, 1
      );
    end if;
  else
    new.verses := null;
    new.verses_per_hour := null;
  end if;

  if tg_op = 'INSERT' and new.verses is not null and coalesce(new.is_imported, false) = false then
    update public.user_books
      set current_verse = coalesce(current_verse, 0) + new.verses
      where user_id = new.user_id and book_id = new.book_id;
  end if;

  return new;
end;
$$;

drop trigger if exists reading_sessions_compute_verses on public.reading_sessions;
create trigger reading_sessions_compute_verses
  before insert or update of start_page, end_page, listening_minutes, duration_minutes, book_id
  on public.reading_sessions
  for each row
  execute function public.compute_session_verses();

-- ===== (C) recalc_book_verses =============================================

create or replace function public.recalc_book_verses()
returns trigger
language plpgsql
as $$
begin
  if new.words_per_physical_page is null then return new; end if;
  if old.words_per_physical_page is not distinct from new.words_per_physical_page then
    return new;
  end if;

  update public.reading_sessions rs
  set
    verses = case
      when rs.pages_read is not null and rs.pages_read > 0 then
        round(((rs.pages_read::numeric * new.words_per_physical_page) / 250)::numeric, 1)
      when rs.listening_minutes is not null and rs.listening_minutes > 0 then
        round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
      else null
    end,
    verses_per_hour = case
      when rs.duration_minutes is not null and rs.duration_minutes > 0 then
        case
          when rs.pages_read is not null and rs.pages_read > 0 then
            round(
              (((rs.pages_read::numeric * new.words_per_physical_page) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          when rs.listening_minutes is not null and rs.listening_minutes > 0 then
            round(
              (((rs.listening_minutes::numeric * 150) / 250)
                / (rs.duration_minutes / 60.0))::numeric, 1)
          else null
        end
      else null
    end
  where rs.book_id = new.id;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where book_id = new.id
      and verses is not null
      and coalesce(is_imported, false) = false
    group by user_id, book_id
  ) totals
  where ub.book_id = new.id
    and ub.user_id = totals.user_id;

  return new;
end;
$$;

drop trigger if exists books_recalc_verses on public.books;
create trigger books_recalc_verses
  after update of words_per_physical_page on public.books
  for each row
  execute function public.recalc_book_verses();

-- ===== (D) backfill_session_verses ========================================

create or replace function public.backfill_session_verses()
returns int
language plpgsql
as $$
declare
  updated_count int := 0;
begin
  with recomputed as (
    update public.reading_sessions rs
    set
      verses = case
        when rs.pages_read is not null and rs.pages_read > 0 then
          round(
            (rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)::numeric,
            1
          )
        when rs.listening_minutes is not null and rs.listening_minutes > 0 then
          round(((rs.listening_minutes::numeric * 150) / 250)::numeric, 1)
        else null
      end,
      verses_per_hour = case
        when rs.duration_minutes is not null and rs.duration_minutes > 0 then
          case
            when rs.pages_read is not null and rs.pages_read > 0 then
              round(
                ((rs.pages_read::numeric * coalesce(b.words_per_physical_page, 250) / 250)
                  / (rs.duration_minutes / 60.0))::numeric,
                1
              )
            when rs.listening_minutes is not null and rs.listening_minutes > 0 then
              round(
                (((rs.listening_minutes::numeric * 150) / 250)
                  / (rs.duration_minutes / 60.0))::numeric,
                1
              )
            else null
          end
        else null
      end
    from public.books b
    where rs.book_id = b.id
    returning rs.id
  )
  select count(*) into updated_count from recomputed;

  update public.user_books ub
  set current_verse = coalesce(totals.v, 0)
  from (
    select user_id, book_id, sum(verses) as v
    from public.reading_sessions
    where verses is not null
      and coalesce(is_imported, false) = false
    group by user_id, book_id
  ) totals
  where ub.user_id = totals.user_id
    and ub.book_id = totals.book_id;

  return updated_count;
end;
$$;

grant execute on function public.backfill_session_verses() to authenticated;

-- ===== (E) Stats + pace + feed + leaderboard RPCs ========================

drop function if exists public.get_user_reading_pace(uuid);

create or replace function public.get_user_reading_pace(
  p_user_id uuid
) returns table (
  pace float,
  raw_pages_per_minute float,
  verses_per_minute float,
  session_count int
)
language sql
security invoker
stable
as $$
  with recent as (
    select pages_read, duration_minutes, verses
    from public.reading_sessions
    where user_id = p_user_id
      and coalesce(is_imported, false) = false
      and pages_read is not null
      and pages_read > 0
      and duration_minutes > 0
    order by created_at desc
    limit 10
  ),
  agg as (
    select
      count(*)::int as c,
      coalesce(avg(pages_read::float / duration_minutes), 0.0) as avg_pages,
      coalesce(avg(case when verses is not null
                        then verses::float / duration_minutes
                        else null end), 0.0) as avg_verses
    from recent
  )
  select
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as pace,
    case when agg.c < 3 then 0.75::float else agg.avg_pages end as raw_pages_per_minute,
    case when agg.c < 3 then 0.75::float else agg.avg_verses end as verses_per_minute,
    agg.c as session_count
  from agg;
$$;

grant execute on function public.get_user_reading_pace(uuid) to authenticated;

drop function if exists public.get_user_stats(uuid, timestamptz, timestamptz);

-- Imported sessions (is_imported = true) carry pages/verses but no duration,
-- so they're INCLUDED in totals (pages, verses, session_count) but EXCLUDED
-- from duration/pace metrics. `imported_session_count` is surfaced separately
-- so the UI can render "X sessions (Y imported)" subtitles.
create or replace function public.get_user_stats(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  total_pages int,
  total_verses numeric,
  total_minutes int,
  session_count int,
  imported_session_count int,
  avg_pace numeric,
  avg_verses_per_hour numeric
)
language sql
security invoker
stable
as $$
  select
    coalesce(sum(pages_read), 0)::int,
    coalesce(round(sum(verses)::numeric, 1), 0),
    coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0)::int,
    count(*)::int,
    coalesce(sum(case when coalesce(is_imported, false) then 1 else 0 end), 0)::int,
    case
      when coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0) > 0
       and coalesce(sum(case when coalesce(is_imported, false) then 0 else pages_read end), 0) > 0
        then round(
          (sum(case when coalesce(is_imported, false) then 0 else pages_read end)::numeric
            / (sum(case when coalesce(is_imported, false) then 0 else duration_minutes end)::numeric / 60.0))::numeric,
          1
        )
      else null
    end,
    case
      when coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0) > 0
       and coalesce(sum(case when coalesce(is_imported, false) then 0 else verses end), 0) > 0
        then round(
          (sum(case when coalesce(is_imported, false) then 0 else verses end)::numeric
            / (sum(case when coalesce(is_imported, false) then 0 else duration_minutes end)::numeric / 60.0))::numeric,
          1
        )
      else null
    end
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end;
$$;

grant execute on function public.get_user_stats(uuid, timestamptz, timestamptz) to authenticated;

drop function if exists public.get_daily_pages(uuid, timestamptz, timestamptz);

-- Daily totals: imported pages/verses are folded into the headline counts
-- (so the daily-bar chart and heatmap reflect the full library), but split
-- out via `imported_pages` / `imported_verses` so the heatmap can render
-- imported intensity in a muted color.
create or replace function public.get_daily_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  day date,
  pages int,
  verses numeric,
  minutes int,
  session_count int,
  imported_pages int,
  imported_verses numeric,
  imported_session_count int
)
language sql
security invoker
stable
as $$
  select
    (created_at at time zone 'UTC')::date,
    coalesce(sum(pages_read), 0)::int,
    coalesce(round(sum(verses)::numeric, 1), 0),
    coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0)::int,
    count(*)::int,
    coalesce(sum(case when coalesce(is_imported, false) then pages_read else 0 end), 0)::int,
    coalesce(round(sum(case when coalesce(is_imported, false) then verses else 0 end)::numeric, 1), 0),
    coalesce(sum(case when coalesce(is_imported, false) then 1 else 0 end), 0)::int
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
  group by 1
  order by 1;
$$;

grant execute on function public.get_daily_pages(uuid, timestamptz, timestamptz) to authenticated;

drop function if exists public.get_weekly_pages(uuid, timestamptz, timestamptz);

-- Weekly totals: imported pages/verses count toward the headline weekly bars,
-- but pace + minutes deliberately exclude imports (no real reading time).
create or replace function public.get_weekly_pages(
  p_user_id uuid,
  p_start timestamptz,
  p_end timestamptz
) returns table (
  week_start date,
  pages int,
  verses numeric,
  minutes int,
  avg_pace numeric,
  avg_verses_per_hour numeric,
  imported_pages int,
  imported_verses numeric
)
language sql
security invoker
stable
as $$
  select
    date_trunc('week', created_at at time zone 'UTC')::date,
    coalesce(sum(pages_read), 0)::int,
    coalesce(round(sum(verses)::numeric, 1), 0),
    coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0)::int,
    case
      when coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0) > 0
       and coalesce(sum(case when coalesce(is_imported, false) then 0 else pages_read end), 0) > 0
        then round(
          (sum(case when coalesce(is_imported, false) then 0 else pages_read end)::numeric
            / (sum(case when coalesce(is_imported, false) then 0 else duration_minutes end)::numeric / 60.0))::numeric,
          1
        )
      else null
    end,
    case
      when coalesce(sum(case when coalesce(is_imported, false) then 0 else duration_minutes end), 0) > 0
       and coalesce(sum(case when coalesce(is_imported, false) then 0 else verses end), 0) > 0
        then round(
          (sum(case when coalesce(is_imported, false) then 0 else verses end)::numeric
            / (sum(case when coalesce(is_imported, false) then 0 else duration_minutes end)::numeric / 60.0))::numeric,
          1
        )
      else null
    end,
    coalesce(sum(case when coalesce(is_imported, false) then pages_read else 0 end), 0)::int,
    coalesce(round(sum(case when coalesce(is_imported, false) then verses else 0 end)::numeric, 1), 0)
  from public.reading_sessions
  where user_id = p_user_id
    and created_at >= p_start
    and created_at < p_end
  group by 1
  order by 1;
$$;

grant execute on function public.get_weekly_pages(uuid, timestamptz, timestamptz) to authenticated;

drop function if exists public.get_personal_records(uuid);

create or replace function public.get_personal_records(
  p_user_id uuid
) returns table (
  max_pages_session int,
  max_verses_session numeric,
  longest_duration_min int,
  fastest_pace numeric,
  fastest_verses_per_hour numeric,
  max_pages_week int,
  max_verses_week numeric,
  longest_streak_days int
)
language sql
security invoker
stable
as $$
  with sessions as (
    select * from public.reading_sessions
    where user_id = p_user_id and coalesce(is_imported, false) = false
  ),
  weeks as (
    select
      date_trunc('week', created_at at time zone 'UTC')::date as week_start,
      sum(pages_read) as pages,
      sum(verses) as verses
    from sessions
    group by 1
  ),
  distinct_days as (
    select distinct (created_at at time zone 'UTC')::date as d from sessions
  ),
  streak_groups as (
    select d, (d - (row_number() over (order by d))::int) as grp from distinct_days
  ),
  streak_lengths as (select count(*)::int as len from streak_groups group by grp)
  select
    coalesce((select max(pages_read) from sessions), 0)::int,
    coalesce((select round(max(verses)::numeric, 1) from sessions), 0),
    coalesce(
      (select max(duration_minutes) from sessions where format is distinct from 'audiobook'),
      0
    )::int,
    (select max(pages_per_hour) from sessions
      where duration_minutes >= 5 and pages_read >= 3
        and format is distinct from 'audiobook' and pages_per_hour is not null),
    (select round(max(verses_per_hour)::numeric, 1) from sessions
      where duration_minutes >= 5 and verses is not null and verses >= 3
        and verses_per_hour is not null),
    coalesce((select max(pages) from weeks), 0)::int,
    coalesce((select round(max(verses)::numeric, 1) from weeks), 0),
    coalesce((select max(len) from streak_lengths), 0)::int;
$$;

grant execute on function public.get_personal_records(uuid) to authenticated;

drop function if exists public.get_user_lifetime_stats(uuid, text);

-- Lifetime stats: imports DO contribute to total pages/verses/sessions and
-- weekly averages (those represent "what's in your library"). The streak is
-- a real-engagement metric and stays excluded.
create or replace function public.get_user_lifetime_stats(
  p_user_id uuid,
  p_tz text default 'UTC'
)
returns table (
  total_pages int,
  total_verses numeric,
  total_sessions int,
  imported_sessions int,
  books_finished int,
  current_streak int,
  avg_weekly_pages int,
  avg_weekly_verses numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  tz text := coalesce(nullif(p_tz, ''), 'UTC');
  today_local date := (now() at time zone tz)::date;
  session_date date;
  streak int := 0;
  cursor_date date := today_local;
  week_count int;
  total_p int;
  total_v numeric;
begin
  select coalesce(sum(pages_read), 0)::int,
         coalesce(round(sum(verses)::numeric, 1), 0),
         count(*)::int,
         coalesce(sum(case when coalesce(is_imported, false) then 1 else 0 end), 0)::int
    into total_pages, total_verses, total_sessions, imported_sessions
    from public.reading_sessions
   where user_id = p_user_id;

  select count(*)::int into books_finished
    from public.user_books
   where user_id = p_user_id and status = 'finished';

  -- Streak walks back through real (non-imported) reading days only.
  for session_date in
    select distinct (created_at at time zone tz)::date
      from public.reading_sessions
     where user_id = p_user_id and coalesce(is_imported, false) = false
     order by 1 desc
  loop
    if streak = 0 then
      if session_date = today_local or session_date = today_local - 1 then
        streak := 1; cursor_date := session_date - 1;
      else exit; end if;
    else
      if session_date = cursor_date then
        streak := streak + 1; cursor_date := session_date - 1;
      else exit; end if;
    end if;
  end loop;
  current_streak := streak;

  -- Average weekly throughput includes imports so a freshly-imported library
  -- doesn't read as "0 pages/week".
  select count(distinct date_trunc('week', created_at at time zone tz))::int,
         coalesce(sum(pages_read), 0)::int,
         coalesce(sum(verses), 0)
    into week_count, total_p, total_v
    from public.reading_sessions
   where user_id = p_user_id;
  avg_weekly_pages := case when week_count > 0 then (total_p / week_count) else 0 end;
  avg_weekly_verses := case when week_count > 0 then round((total_v / week_count)::numeric, 1) else 0 end;

  return next;
end;
$$;

grant execute on function public.get_user_lifetime_stats(uuid, text) to authenticated;

-- Feed event emitter — include verses.
-- Imported (synthetic) sessions never emit feed events; they're a private
-- backfill of someone's library, not social activity. Guard before any other
-- work so we don't pay the books lookup either.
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
  if coalesce(new.is_imported, false) then
    return new;
  end if;

  select * into bk from public.books where id = new.book_id;

  if bk.total_pages is not null and bk.total_pages > 0 and new.end_page is not null then
    progress_pct := round((new.end_page::numeric / bk.total_pages) * 100)::int;
  else
    progress_pct := null;
  end if;

  delete from public.feed_events
    where event_type = 'book_started'
      and user_id = new.user_id
      and book_id = new.book_id
      and created_at > now() - interval '5 minutes';

  insert into public.feed_events (
    user_id, event_type, session_id, book_id, metadata, created_at
  )
  values (
    new.user_id, 'session', new.id, new.book_id,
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
        bk.total_pages is not null and new.end_page is not null
        and new.end_page >= bk.total_pages
      )
    ),
    new.created_at
  );

  return new;
end;
$$;

drop trigger if exists session_feed_event_trigger on public.reading_sessions;
create trigger session_feed_event_trigger
  after insert on public.reading_sessions
  for each row execute function public.emit_session_feed_event();

-- Leaderboard ranks by verses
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
    select following_id from public.follows where follower_id = p_user_id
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

-- ===== (E.1) Streak trigger override =====================================
-- Mirror of migration 11's update_streak() with an explicit is_imported guard
-- at the top so synthetic Goodreads-import rows never feed the streak engine.
-- The 5-minute duration floor below would catch them today (the importer
-- writes duration_minutes = 0), but encoding the intent prevents future
-- regressions if the importer ever switches to a non-zero default.
create or replace function public.update_streak()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tz text;
  today_local date;
  yesterday_local date;
  row public.user_streaks%rowtype;
  new_streak int;
  new_last date;
  new_freeze date;
  new_longest int;
begin
  if coalesce(new.is_imported, false) then
    return new;
  end if;

  if new.duration_minutes is null or new.duration_minutes < 5 then
    return new;
  end if;

  select timezone into tz from public.users where id = new.user_id;
  tz := coalesce(nullif(tz, ''), 'UTC');

  today_local := (new.created_at at time zone tz)::date;
  yesterday_local := today_local - 1;

  select * into row from public.user_streaks where user_id = new.user_id;

  if not found then
    insert into public.user_streaks (user_id, current_streak, longest_streak, last_active_date)
    values (new.user_id, 1, 1, today_local);
    perform public.award_streak_badges(new.user_id, 1);
    return new;
  end if;

  new_freeze := row.streak_freeze_used_at;

  if row.last_active_date = today_local then
    return new;
  elsif row.last_active_date = yesterday_local then
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at = yesterday_local then
    new_streak := row.current_streak + 1;
    new_last := today_local;
  elsif row.last_active_date = today_local - 2
        and row.streak_freeze_used_at is null then
    new_streak := row.current_streak + 1;
    new_last := today_local;
    new_freeze := yesterday_local;
  else
    new_streak := 1;
    new_last := today_local;
  end if;

  new_longest := greatest(row.longest_streak, new_streak);

  update public.user_streaks
    set current_streak = new_streak,
        longest_streak = new_longest,
        last_active_date = new_last,
        streak_freeze_used_at = new_freeze,
        updated_at = now()
    where user_id = new.user_id;

  perform public.award_streak_badges(new.user_id, new_streak);

  return new;
end;
$$;

drop trigger if exists reading_session_streak_trigger on public.reading_sessions;
create trigger reading_session_streak_trigger
  after insert on public.reading_sessions
  for each row execute function public.update_streak();

-- ===== (E.2) Annual reading goals ========================================
-- One row per (user, year, goal_type). MVP only ships goal_type =
-- 'annual_verses' but the column lets us add weekly_verses or
-- books_completed later without a migration.
--
-- `milestones_hit` is a jsonb array of strings ("25", "50", ...) that the
-- session-insert trigger appends to when a percentage threshold is crossed
-- for the first time. The trigger also writes a feed_event so milestones
-- appear in the social feed exactly once.

create table if not exists public.user_goals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references public.users(id) on delete cascade,
  year int not null,
  goal_type text not null default 'annual_verses',
  target_value int not null,
  milestones_hit jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year, goal_type)
);

create index if not exists user_goals_user_year_idx
  on public.user_goals (user_id, year);

alter table public.user_goals enable row level security;

drop policy if exists "user_goals readable to self or follower" on public.user_goals;
create policy "user_goals readable to self or follower"
  on public.user_goals for select using (
    user_id = auth.uid()
    or exists (
      select 1 from public.follows
      where follower_id = auth.uid() and following_id = user_goals.user_id
    )
  );

drop policy if exists "user_goals writable to self" on public.user_goals;
create policy "user_goals writable to self"
  on public.user_goals for insert with check (user_id = auth.uid());

drop policy if exists "user_goals updatable by self" on public.user_goals;
create policy "user_goals updatable by self"
  on public.user_goals for update using (user_id = auth.uid());

drop policy if exists "user_goals deletable by self" on public.user_goals;
create policy "user_goals deletable by self"
  on public.user_goals for delete using (user_id = auth.uid());

-- Allow the feed-events policy to surface goal_milestone events. Add the
-- new event_type to the check constraint if it isn't already there.
do $$
declare
  has_milestone boolean;
begin
  select pg_get_constraintdef(c.oid) ilike '%goal_milestone%'
    into has_milestone
    from pg_constraint c
   where c.conrelid = 'public.feed_events'::regclass
     and c.contype = 'c'
     and c.conname = 'feed_events_event_type_check';
  if not coalesce(has_milestone, false) then
    alter table public.feed_events drop constraint if exists feed_events_event_type_check;
    alter table public.feed_events
      add constraint feed_events_event_type_check
      check (event_type in (
        'session', 'book_started', 'book_finished', 'streak_milestone',
        'goal_milestone'
      ));
  end if;
end $$;

-- Returns the current year's annual verses goal + computed progress.
-- The `LEFT JOIN` means a user with no sessions yet still gets a row back.
-- If the user has no goal row at all, the function returns zero rows and
-- the client renders a "Set goal" CTA.
drop function if exists public.get_annual_goal_progress(uuid);

create or replace function public.get_annual_goal_progress(p_user_id uuid)
returns table (
  year int,
  target_value int,
  current_verses numeric,
  percentage numeric,
  projected_total numeric,
  on_track boolean,
  pace_status text,
  needed_per_day numeric,
  milestones_hit jsonb
)
language sql
security invoker
stable
as $$
  with ug as (
    select * from public.user_goals
     where user_id = p_user_id
       and year = extract(year from now())::int
       and goal_type = 'annual_verses'
     limit 1
  ),
  totals as (
    select coalesce(sum(rs.verses), 0)::numeric as v
      from public.reading_sessions rs
     where rs.user_id = p_user_id
       and rs.verses is not null
       and extract(year from rs.created_at)::int = (select year from ug)
  ),
  reckon as (
    select
      ug.year,
      ug.target_value,
      ug.milestones_hit,
      totals.v as current_verses,
      greatest(extract(doy from now())::numeric, 1) as doy,
      -- Days remaining in the year, including today (so a fresh year has 365).
      greatest(
        (date_trunc('year', now()) + interval '1 year' - interval '1 day')::date
          - now()::date + 1,
        1
      )::numeric as days_remaining
    from ug, totals
  )
  select
    r.year,
    r.target_value,
    r.current_verses,
    round((r.current_verses / nullif(r.target_value, 0)) * 100, 1) as percentage,
    round((r.current_verses / r.doy) * 365, 0) as projected_total,
    ((r.current_verses / r.doy) * 365) >= r.target_value as on_track,
    case
      when r.current_verses >= (r.target_value * (r.doy / 365.0)) then 'on_track'
      when r.current_verses >= (r.target_value * (r.doy / 365.0) * 0.85) then 'slightly_behind'
      else 'behind'
    end as pace_status,
    case
      when r.current_verses >= r.target_value then 0::numeric
      else round((r.target_value - r.current_verses) / r.days_remaining, 1)
    end as needed_per_day,
    r.milestones_hit
  from reckon r;
$$;

grant execute on function public.get_annual_goal_progress(uuid) to authenticated;

-- After every (non-imported) session insert, see if the user just crossed a
-- 25/50/75/100 threshold on this year's goal. If so, append to
-- milestones_hit and emit a goal_milestone feed event. Each milestone fires
-- exactly once per (user, year) — re-running the trigger after a re-insert
-- is a no-op because the milestone is already in the jsonb array.
create or replace function public.check_goal_milestones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  goal record;
  current_total numeric;
  pct numeric;
  thresholds int[] := array[25, 50, 75, 100];
  t int;
  hit text;
begin
  if coalesce(new.is_imported, false) then
    return new;
  end if;
  if new.verses is null or new.verses <= 0 then
    return new;
  end if;

  select id, target_value, milestones_hit, year
    into goal
    from public.user_goals
   where user_id = new.user_id
     and goal_type = 'annual_verses'
     and year = extract(year from new.created_at)::int
   limit 1;

  if not found or goal.target_value is null or goal.target_value <= 0 then
    return new;
  end if;

  select coalesce(sum(verses), 0)::numeric
    into current_total
    from public.reading_sessions
   where user_id = new.user_id
     and verses is not null
     and extract(year from created_at)::int = goal.year;

  pct := (current_total / goal.target_value) * 100;

  foreach t in array thresholds loop
    hit := t::text;
    if pct >= t and not (goal.milestones_hit ? hit) then
      update public.user_goals
         set milestones_hit = goal.milestones_hit || to_jsonb(hit),
             updated_at = now()
       where id = goal.id;

      -- Refresh the in-memory copy so the next iteration in the same insert
      -- (e.g. a single huge session that crosses 50% AND 75%) also appends.
      goal.milestones_hit := goal.milestones_hit || to_jsonb(hit);

      insert into public.feed_events (
        user_id, event_type, session_id, book_id, metadata, created_at
      ) values (
        new.user_id,
        'goal_milestone',
        new.id,
        new.book_id,
        jsonb_build_object(
          'percentage',     t,
          'current_verses', round(current_total, 1),
          'target_verses',  goal.target_value,
          'year',           goal.year
        ),
        new.created_at
      );
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists session_goal_milestone_trigger on public.reading_sessions;
create trigger session_goal_milestone_trigger
  after insert on public.reading_sessions
  for each row execute function public.check_goal_milestones();

-- Keep updated_at fresh on edits so we can tell when the user re-targets.
create or replace function public.user_goals_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_goals_touch_updated_at on public.user_goals;
create trigger user_goals_touch_updated_at
  before update on public.user_goals
  for each row execute function public.user_goals_touch_updated_at();

notify pgrst, 'reload schema';

-- ===== (F) Admin RPCs =====================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'alinawangxuan15@gmail.com';
$$;

grant execute on function public.is_admin() to authenticated;

-- Wrapper: recompute all session verses + user_books progress + repair feed.
create or replace function public.refresh_verses_backend()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_sessions int;
  inserted_feed int := 0;
  deleted_ghosts int;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  updated_sessions := public.backfill_session_verses();

  -- Fill in missing session feed_events (e.g. for sessions that predated the
  -- session_feed_event_trigger, or where emit_session_feed_event failed silently).
  with ins as (
    insert into public.feed_events (
      user_id, event_type, session_id, book_id, metadata, created_at
    )
    select
      rs.user_id, 'session', rs.id, rs.book_id,
      jsonb_build_object(
        'pages_read',        rs.pages_read,
        'duration_minutes',  rs.duration_minutes,
        'listening_minutes', rs.listening_minutes,
        'pages_per_hour',    rs.pages_per_hour,
        'verses',            rs.verses,
        'verses_per_hour',   rs.verses_per_hour,
        'start_page',        rs.start_page,
        'end_page',          rs.end_page,
        'format',            rs.format,
        'note',              rs.note,
        'rating',            rs.rating,
        'is_live',           rs.is_live,
        'is_estimated',      coalesce(rs.is_estimated, false),
        'book_title',        bk.title,
        'book_author',       bk.author,
        'book_cover_url',    bk.cover_url,
        'book_total_pages',  bk.total_pages,
        'book_progress_pct', case
          when bk.total_pages is not null and bk.total_pages > 0 and rs.end_page is not null
            then round((rs.end_page::numeric / bk.total_pages) * 100)::int
          else null
        end,
        'is_completion', (
          bk.total_pages is not null and rs.end_page is not null
          and rs.end_page >= bk.total_pages
        )
      ),
      rs.created_at
    from public.reading_sessions rs
    join public.books bk on bk.id = rs.book_id
    where coalesce(rs.is_imported, false) = false
      and not exists (
        select 1 from public.feed_events fe
        where fe.event_type = 'session' and fe.session_id = rs.id
      )
    returning 1
  )
  select count(*) into inserted_feed from ins;

  -- Sweep any feed_events that were emitted for imported sessions before this
  -- guard existed. Imported sessions should never appear in the social feed.
  with del_imported as (
    delete from public.feed_events fe
     using public.reading_sessions rs
     where fe.event_type = 'session'
       and fe.session_id = rs.id
       and coalesce(rs.is_imported, false) = true
     returning 1
  )
  select count(*) from del_imported;

  -- Also backfill verses metadata onto existing session feed_events that
  -- were emitted before the trigger included it.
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

  -- Sweep ghost session feed_events (session row was deleted).
  with del as (
    delete from public.feed_events fe
    where fe.event_type = 'session'
      and fe.session_id is not null
      and not exists (
        select 1 from public.reading_sessions rs where rs.id = fe.session_id
      )
    returning 1
  )
  select count(*) into deleted_ghosts from del;

  return jsonb_build_object(
    'updated_sessions', updated_sessions,
    'inserted_feed_events', inserted_feed,
    'deleted_ghost_feed_events', deleted_ghosts
  );
end;
$$;

grant execute on function public.refresh_verses_backend() to authenticated;

-- Wipe a user's reading history, keeping shelf + profile.
create or replace function public.admin_reset_user_data(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  deleted_sessions int;
  deleted_feed int;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  select id into uid from public.users where username = p_username;
  if uid is null then
    raise exception 'User % not found', p_username;
  end if;

  with d as (delete from public.feed_events where user_id = uid returning 1)
  select count(*) into deleted_feed from d;

  with d as (delete from public.reading_sessions where user_id = uid returning 1)
  select count(*) into deleted_sessions from d;

  update public.user_books
     set current_page = 0,
         current_verse = 0,
         total_time_minutes = 0,
         average_pace = null,
         started_at = null,
         finished_at = null,
         status = case when status = 'finished' then 'want_to_read' else status end
   where user_id = uid;

  delete from public.user_streaks where user_id = uid;

  return jsonb_build_object(
    'user_id', uid,
    'username', p_username,
    'deleted_sessions', deleted_sessions,
    'deleted_feed_events', deleted_feed
  );
end;
$$;

grant execute on function public.admin_reset_user_data(text) to authenticated;

-- Enrich a single book by id (calls out to your edge function ideally, but
-- here we just force-null so the client-side engine will re-run on next open).
create or replace function public.admin_rescan_book_word_counts()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cnt int;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  -- Mark everything for re-enrichment by clearing the source. The in-app
  -- enrichBookAsync / Edge function `enrich-book-word-counts` will repopulate.
  with updated as (
    update public.books
       set estimated_word_count = null,
           standardized_pages = null,
           words_per_physical_page = null,
           word_count_source = null
     where word_count_source is distinct from 'user_provided'
     returning 1
  )
  select count(*) into cnt from updated;

  return jsonb_build_object('books_marked_for_reestimation', cnt);
end;
$$;

grant execute on function public.admin_rescan_book_word_counts() to authenticated;

-- Diagnostic: dump recent feed_events joined with the underlying reading_sessions
-- so we can see what's actually in metadata without needing SQL editor access.
create or replace function public.admin_recent_feed_events(p_limit int default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'not authorized';
  end if;

  select coalesce(jsonb_agg(row_to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
    into rows
  from (
    select
      fe.id             as feed_event_id,
      fe.event_type,
      fe.session_id,
      fe.book_id,
      fe.user_id,
      fe.created_at,
      fe.metadata,
      to_jsonb(rs)      as session_row,
      to_jsonb(bk)      as book_row,
      p.username        as author_username
    from public.feed_events fe
    left join public.reading_sessions rs on rs.id = fe.session_id
    left join public.books bk           on bk.id = fe.book_id
    left join public.profiles p         on p.id  = fe.user_id
    order by fe.created_at desc
    limit greatest(coalesce(p_limit, 10), 1)
  ) t;

  return jsonb_build_object(
    'count', jsonb_array_length(rows),
    'events', rows
  );
end;
$$;

grant execute on function public.admin_recent_feed_events(int) to authenticated;

-- ===== (G) One-shot repair ================================================

select public.backfill_session_verses();

-- Fill in any missing session feed_events.
insert into public.feed_events (
  user_id, event_type, session_id, book_id, metadata, created_at
)
select
  rs.user_id, 'session', rs.id, rs.book_id,
  jsonb_build_object(
    'pages_read',        rs.pages_read,
    'duration_minutes',  rs.duration_minutes,
    'listening_minutes', rs.listening_minutes,
    'pages_per_hour',    rs.pages_per_hour,
    'verses',            rs.verses,
    'verses_per_hour',   rs.verses_per_hour,
    'start_page',        rs.start_page,
    'end_page',          rs.end_page,
    'format',            rs.format,
    'note',              rs.note,
    'rating',            rs.rating,
    'is_live',           rs.is_live,
    'is_estimated',      coalesce(rs.is_estimated, false),
    'book_title',        bk.title,
    'book_author',       bk.author,
    'book_cover_url',    bk.cover_url,
    'book_total_pages',  bk.total_pages,
    'book_progress_pct', case
      when bk.total_pages is not null and bk.total_pages > 0 and rs.end_page is not null
        then round((rs.end_page::numeric / bk.total_pages) * 100)::int
      else null
    end,
    'is_completion', (
      bk.total_pages is not null and rs.end_page is not null
      and rs.end_page >= bk.total_pages
    )
  ),
  rs.created_at
from public.reading_sessions rs
join public.books bk on bk.id = rs.book_id
where not exists (
  select 1 from public.feed_events fe
  where fe.event_type = 'session' and fe.session_id = rs.id
);

-- Backfill verses metadata on existing session feed_events.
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

-- Sweep ghost session feed_events.
delete from public.feed_events fe
  where fe.event_type = 'session'
    and fe.session_id is not null
    and not exists (
      select 1 from public.reading_sessions rs where rs.id = fe.session_id
    );

-- Done. You can now use the in-app Admin panel to re-run these operations.
