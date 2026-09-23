// Supabase Edge Function: send-push
//
// Triggered by a Postgres webhook on INSERT to public.notifications (or invoked
// on a schedule). Reads unsent notifications, looks up the recipient's push
// tokens, and POSTs to the Expo Push API.
//
// Deploy: supabase functions deploy send-push
// Schedule (optional): supabase functions schedule send-push --cron "* * * * *"
//
// Required env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PUSH_WEBHOOK_SECRET
// (Set via `supabase secrets set`.)
//
// Auth: every caller (the database webhook / cron job) must send
//   x-webhook-secret: <PUSH_WEBHOOK_SECRET>
// The anon key is a valid JWT, so verify_jwt alone would let any client drain
// and mark the notification queue. Requests without the secret get a 401, and
// the function refuses to run at all if the secret isn't configured.

// @ts-expect-error — Deno-only import, resolved at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// @ts-expect-error — Deno global.
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

type NotificationRow = {
  id: string;
  user_id: string;
  type:
    | 'book_finished'
    | 'props_received'
    | 'new_follower'
    | 'new_comment'
    | 'streak_at_risk'
    | 'streak_frozen';
  actor_id: string | null;
  session_id: string | null;
  book_id: string | null;
  data: Record<string, unknown>;
  delivered_at: string | null;
};

type PushTokenRow = { token: string; platform: string };

type ExpoPushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default';
  priority?: 'default' | 'high';
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function buildMessage(n: NotificationRow): { title: string; body: string } {
  const actorName = (n.data?.actor_name as string) ?? 'Someone';
  const bookTitle = (n.data?.book_title as string) ?? 'a book';
  const streak = (n.data?.streak as number) ?? 0;
  switch (n.type) {
    case 'book_finished':
      return { title: 'Book finished', body: `${actorName} finished ${bookTitle}` };
    case 'props_received':
      return { title: 'New props', body: `${actorName} gave you props` };
    case 'new_follower':
      return { title: 'New follower', body: `${actorName} followed you` };
    case 'new_comment':
      return { title: 'New comment', body: `${actorName} commented on your session` };
    case 'streak_at_risk':
      return {
        title: `🔥 ${streak}-day streak at risk`,
        body: 'Log a session tonight to keep it alive.',
      };
    case 'streak_frozen':
      return {
        title: 'Streak saved',
        body: `Your freeze kicked in. ${streak}-day streak intact — log tomorrow to keep it.`,
      };
  }
}

// Constant-time comparison so the secret can't be recovered by timing.
function secretsMatch(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const expectedSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!expectedSecret) {
    return new Response(JSON.stringify({ error: 'PUSH_WEBHOOK_SECRET is not set' }), { status: 500 });
  }
  if (!secretsMatch(req.headers.get('x-webhook-secret') ?? '', expectedSecret)) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: pending, error } = await db
    .from('notifications')
    .select('id, user_id, type, actor_id, session_id, book_id, data, delivered_at')
    .is('delivered_at', null)
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  if (!pending || pending.length === 0) {
    return new Response(JSON.stringify({ sent: 0 }), { status: 200 });
  }

  const userIds = [...new Set(pending.map((n) => n.user_id))];
  const { data: tokens } = await db
    .from('push_tokens')
    .select('user_id, token, platform')
    .in('user_id', userIds);

  const tokensByUser = new Map<string, PushTokenRow[]>();
  for (const t of (tokens ?? []) as (PushTokenRow & { user_id: string })[]) {
    const arr = tokensByUser.get(t.user_id) ?? [];
    arr.push({ token: t.token, platform: t.platform });
    tokensByUser.set(t.user_id, arr);
  }

  const messages: ExpoPushMessage[] = [];
  const deliveredIds: string[] = [];
  for (const n of pending as NotificationRow[]) {
    const userTokens = tokensByUser.get(n.user_id) ?? [];
    const { title, body } = buildMessage(n);
    for (const t of userTokens) {
      messages.push({
        to: t.token,
        title,
        body,
        sound: 'default',
        priority: 'high',
        data: { notificationId: n.id, type: n.type, sessionId: n.session_id },
      });
    }
    deliveredIds.push(n.id);
  }

  if (messages.length > 0) {
    // Expo accepts up to 100 messages per request.
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(chunk),
      });
    }
  }

  if (deliveredIds.length > 0) {
    await db
      .from('notifications')
      .update({ delivered_at: new Date().toISOString() })
      .in('id', deliveredIds);
  }

  return new Response(
    JSON.stringify({ sent: messages.length, notifications: deliveredIds.length }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
