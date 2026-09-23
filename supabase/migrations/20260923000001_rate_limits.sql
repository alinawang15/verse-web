-- ============================================================================
-- Fixed-window rate limiting for edge functions that spend money (the Claude
-- call in generate-reflection-question). Only the service role touches this:
-- RLS is on with no policies, and the function is not granted to clients.
-- ============================================================================

create table if not exists public.rate_limits (
  user_id uuid not null references public.users(id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (user_id, bucket, window_start)
);

alter table public.rate_limits enable row level security;

-- Returns true and records the call if the user is under p_limit calls for
-- p_bucket in the current p_window_seconds window; false otherwise.
create or replace function public.consume_rate_limit(
  p_user_id uuid,
  p_bucket text,
  p_limit int,
  p_window_seconds int
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  insert into public.rate_limits (user_id, bucket, window_start, count)
  values (p_user_id, p_bucket, v_window, 1)
  on conflict (user_id, bucket, window_start)
  do update set count = public.rate_limits.count + 1
  returning count into v_count;

  -- Opportunistic cleanup of old windows for this user/bucket.
  delete from public.rate_limits
   where user_id = p_user_id and bucket = p_bucket and window_start < v_window;

  return v_count <= p_limit;
end;
$$;

revoke execute on function public.consume_rate_limit(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(uuid, text, int, int) to service_role;

notify pgrst, 'reload schema';
