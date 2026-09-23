# Verse Web — backend setup

The web app talks to the **same Supabase project** as the iOS app. Two one-time
steps are needed before sign-up / login work end to end.

## 1. Database schema

`supabase/migrations/` is the single source of truth for the schema. Apply it
with the Supabase CLI (no Docker needed):

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push        # applies any migrations not yet recorded as applied
```

To change the schema, add a new file with `supabase migration new <name>`,
then `supabase db push`, then regenerate the TypeScript types:

```bash
npm run db:types        # writes lib/database.types.ts from the linked project
```

Never edit a migration that has already been pushed; add a new one instead.

## 2. Handle email confirmation

This project has **Confirm email** turned on, which is why logging in a brand-new
account returns *"Email not confirmed."* Pick one:

- **Recommended for dev — turn it off:** Dashboard → **Authentication** →
  **Sign In / Providers** → **Email** → toggle **Confirm email OFF** → Save.
  New sign-ups then log in immediately.
  - Your already-registered test user is still unconfirmed. Confirm it in
    **Authentication → Users → (your user) → ⋯ → Confirm email**, or just sign
    up again after turning confirmation off.

- **Keep it on (production-style):** the app now handles the full flow —
  sign-up shows a "Check your inbox" screen, the emailed link lands on
  `/auth/callback` and establishes the session, and both the sign-up and login
  screens offer **Resend confirmation email**. For the emailed link to return
  to the app, add your site URL under **Authentication → URL Configuration →
  Redirect URLs** (e.g. `http://localhost:3000/**` for dev, and your Vercel URL
  for prod).

## 3. Env

`.env.local` (gitignored) holds:
```
NEXT_PUBLIC_SUPABASE_URL=https://gkmrarmawnzanrbbuqyn.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

## 4. Edge function secrets

Both edge functions refuse to run without their secrets:

```bash
supabase secrets set PUSH_WEBHOOK_SECRET=$(openssl rand -hex 32)
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
# optional
supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5 REFLECTION_RATE_LIMIT_PER_HOUR=20
supabase functions deploy send-push generate-reflection-question
```

- **send-push**: whatever calls it (the database webhook on `notifications`,
  or a cron job) must send the header `x-webhook-secret: <PUSH_WEBHOOK_SECRET>`.
  Add it under Database → Webhooks → *your hook* → HTTP Headers. Calls without
  it get a 401.
- **generate-reflection-question**: callers must be signed in (the user comes
  from their JWT, not the request body) and are limited to
  `REFLECTION_RATE_LIMIT_PER_HOUR` Claude generations per hour.

## 5. Tests

| Command | What it runs | Needs |
|---|---|---|
| `npm test` | Vitest unit tests (`lib/**/*.test.ts`) | nothing |
| `npm run test:db` | pgTAP RLS/RPC tests (`supabase/tests/database`) | `supabase start` (Docker) |
| `npm run test:e2e` | Playwright browser tests (`e2e/`) | `supabase start`, a build, and the env below |

For the end-to-end tests, point the app at the **local** stack (the spec
refuses to run against anything but localhost):

```bash
supabase start
supabase status -o env   # copy API_URL, ANON_KEY, SERVICE_ROLE_KEY
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
export SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY>
npm run build && npx playwright install chromium && npm run test:e2e
```

CI runs all three on every push and PR (the `integration` job).
