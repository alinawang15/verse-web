# Verse Web — backend setup

The web app talks to the **same Supabase project** as the iOS app. Two one-time
steps are needed before sign-up / login work end to end.

## 1. Create the database tables

The app's schema was never applied to this project (the Table Editor is empty).
Apply it once:

**Easiest — SQL Editor (paste once):**
1. Supabase dashboard → your project → **SQL Editor** → **New query**.
2. Open [`supabase/schema.sql`](supabase/schema.sql), copy the whole file, paste, **Run**.
3. **Table Editor** should now show: `users`, `books`, `user_books`,
   `reading_sessions`, `follows`, `props`, `comments`, `user_goals`,
   `user_streaks`, `reflections`, `feed_events`, and more.

**Alternative — Supabase CLI:**
```bash
supabase login
supabase link --project-ref gkmrarmawnzanrbbuqyn
supabase db push        # applies supabase/migrations/* in order
```

> The verses computation layer (triggers + RPCs) lives in
> `supabase/scripts/bootstrap_verses_backend.sql` and is already included in
> the migrations. If stats/leaderboard RPCs ever error with "function not
> found", paste that script into the SQL Editor too.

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
