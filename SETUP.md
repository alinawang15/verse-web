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
