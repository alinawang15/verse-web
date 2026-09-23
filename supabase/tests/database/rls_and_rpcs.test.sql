-- Row-level security and RPC tests. Run against a local stack:
--   supabase start && supabase test db
-- Everything runs in one transaction that is rolled back at the end.

begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

-- ---------------------------------------------------------------- fixtures
-- Reader A owns a public book and a private book; reader B follows A.

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.local'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.local');

insert into public.users (id, username) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'reader_a'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'reader_b');

insert into public.books (id, title, author, total_pages) values
  ('b0000000-0000-0000-0000-000000000001', 'Public Book', 'Author', 300),
  ('b0000000-0000-0000-0000-000000000002', 'Secret Book', 'Author', 300),
  ('b0000000-0000-0000-0000-000000000003', 'Short Book',  'Author', 10);

insert into public.follows (follower_id, following_id) values
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001');

insert into public.user_books (user_id, book_id, status, current_page, is_private) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'reading', 0, false),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'reading', 0, true);

insert into public.reading_sessions (user_id, book_id, start_page, end_page, duration_minutes, client_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 0, 20, 30, 'fixture-a-public'),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 0, 20, 30, 'fixture-a-private');

-- ------------------------------------------------------ as reader B (other)

set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;

select is(
  (select count(*)::int from public.user_books where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  1, 'B sees only the non-private shelf row of A');

select is(
  (select count(*)::int from public.reading_sessions where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  1, 'B sees only sessions for A''s non-private book');

select is(
  (select count(*)::int from public.feed_events
    where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and book_id = 'b0000000-0000-0000-0000-000000000002'),
  0, 'B (a follower) sees no feed events for A''s private book');

select ok(
  (select count(*) from public.feed_events
    where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
      and book_id = 'b0000000-0000-0000-0000-000000000001') > 0,
  'B (a follower) sees feed events for A''s public book');

select throws_ok(
  $$insert into public.reading_sessions (user_id, book_id, duration_minutes)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 5)$$,
  '42501', null, 'B cannot insert a session as A');

select throws_ok(
  $$insert into public.user_stickers (user_id, sticker_id, count)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 16, 99)$$,
  '42501', null, 'B cannot write stickers directly (only via pull_sticker)');

update public.users set bio = 'hacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.user_books set current_page = 999
  where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';

select throws_ok(
  $$select public.consume_rate_limit('bbbbbbbb-0000-0000-0000-000000000002', 'x', 100, 60)$$,
  '42501', null, 'clients cannot call consume_rate_limit');

select is(
  (select count(*)::int from public.rate_limits), 0, 'clients cannot read rate_limits');

-- log_reading_session: creates the shelf row and session for the caller.
select isnt(
  public.log_reading_session(
    p_book_id => 'b0000000-0000-0000-0000-000000000001',
    p_duration_minutes => 25,
    p_client_id => 'b-log-1',
    p_start_page => 0,
    p_end_page => 40,
    p_format => 'paperback',
    p_note => '  ',
    p_rating => 4),
  null, 'log_reading_session returns a session id');

select results_eq(
  $$select user_id, status, current_page from public.user_books
     where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'
       and book_id = 'b0000000-0000-0000-0000-000000000001'$$,
  $$values ('bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'reading'::text, 40)$$,
  'log_reading_session puts the book on the caller''s shelf as reading at the end page');

select results_eq(
  $$select user_id, pages_read, note from public.reading_sessions where client_id = 'b-log-1'$$,
  $$values ('bbbbbbbb-0000-0000-0000-000000000002'::uuid, 40, null::text)$$,
  'the session is owned by the caller, and a blank note is stored as null');

select is(
  public.log_reading_session(
    p_book_id => 'b0000000-0000-0000-0000-000000000001',
    p_duration_minutes => 25,
    p_client_id => 'b-log-1',
    p_start_page => 0,
    p_end_page => 40),
  (select id from public.reading_sessions where client_id = 'b-log-1'),
  'retrying with the same client_id returns the original session');

select is(
  (select count(*)::int from public.reading_sessions where client_id = 'b-log-1'),
  1, 'a retry does not insert a duplicate session');

select lives_ok(
  $$select public.log_reading_session(
      p_book_id => 'b0000000-0000-0000-0000-000000000003',
      p_duration_minutes => 10, p_client_id => 'b-log-2', p_start_page => 0, p_end_page => 10)$$,
  'B logs the whole of a 10-page book');

select results_eq(
  $$select status, current_page, finished_at is not null from public.user_books
     where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'
       and book_id = 'b0000000-0000-0000-0000-000000000003'$$,
  $$values ('finished'::text, 10, true)$$,
  'reaching the last page auto-finishes the book');

select lives_ok(
  $$select public.log_reading_session(
      p_book_id => 'b0000000-0000-0000-0000-000000000003',
      p_duration_minutes => 5, p_client_id => 'b-log-3', p_start_page => 2, p_end_page => 5)$$,
  'B logs a re-read session on the finished book');

select results_eq(
  $$select status, current_page from public.user_books
     where user_id = 'bbbbbbbb-0000-0000-0000-000000000002'
       and book_id = 'b0000000-0000-0000-0000-000000000003'$$,
  $$values ('finished'::text, 10)$$,
  'a later re-read session never moves current_page backwards or un-finishes the book');

select throws_ok(
  $$select public.log_reading_session(
      p_book_id => 'b0000000-0000-0000-0000-000000000001',
      p_duration_minutes => 5, p_client_id => '')$$,
  '22023', null, 'log_reading_session requires a client_id');

reset role;

-- ------------------------------------------------------------ as anonymous

set local request.jwt.claims to '{"role":"anon"}';
set local role anon;

select throws_ok(
  $$select public.log_reading_session(
      p_book_id => 'b0000000-0000-0000-0000-000000000001',
      p_duration_minutes => 5, p_client_id => 'anon-1')$$,
  '42501', null, 'anonymous callers cannot log sessions');

select is(
  (select count(*)::int from public.user_books
    where book_id = 'b0000000-0000-0000-0000-000000000002'),
  0, 'anonymous callers cannot see private shelf rows');

reset role;

-- ------------------------------------------------------- as reader A (owner)

set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;

select is(
  (select count(*)::int from public.user_books where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  2, 'A sees all of their own shelf rows, private included');

select is(
  (select count(*)::int from public.reading_sessions where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  2, 'A sees their own private sessions');

reset role;

-- ------------------------------------------- effects of B's blocked writes

select results_eq(
  $$select bio, (select max(current_page) from public.user_books
                  where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
      from public.users where id = 'aaaaaaaa-0000-0000-0000-000000000001'$$,
  $$values (null::text, 0)$$,
  'B''s updates to A''s profile and shelf changed nothing');

-- ---------------------------------------------- rate limiter (service role)

select ok(
  public.consume_rate_limit('aaaaaaaa-0000-0000-0000-000000000001', 'test', 2, 3600),
  'rate limit: first call allowed');
select ok(
  public.consume_rate_limit('aaaaaaaa-0000-0000-0000-000000000001', 'test', 2, 3600),
  'rate limit: second call allowed');
select ok(
  not public.consume_rate_limit('aaaaaaaa-0000-0000-0000-000000000001', 'test', 2, 3600),
  'rate limit: third call in the window is refused');

select * from finish();
rollback;
