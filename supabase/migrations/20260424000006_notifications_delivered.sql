-- Track push delivery so the send-push Edge Function can claim unsent rows.
alter table public.notifications
  add column if not exists delivered_at timestamptz;

create index if not exists notifications_pending_idx
  on public.notifications (created_at)
  where delivered_at is null;
