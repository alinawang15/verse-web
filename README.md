# Verse

**Strava for readers.** Track pages, keep a daily streak, and race your friends up a weekly leaderboard.

Live: **[versereading.com](https://versereading.com)**

Verse turns reading into a habit you can see. This is the web version of the Verse iOS app (Expo / React Native), rebuilt as a Next.js website that reuses the same Supabase backend.

![Verse landing page](docs/screenshot.png)

---

## Features

- **Live reading timer** and quick manual logging for each session
- **Verses**, a normalized unit where 1 verse = 250 words, so paperback, Kindle, and audiobook progress are directly comparable
- **Daily streaks**, annual goals, and milestone badges
- **Activity feed** with props (claps) and comments
- **Weekly leaderboard** and social following
- **Stats**: weekly totals, goal ring, activity heatmap, and personal records
- **Reader's Almanac stickers**: share a session to open a pack and collect a 16-sticker set across five rarities, with rare pulls weighted by how much you read and your streak
- **Goodreads import** (CSV) and shareable session cards
- **Multi-step onboarding** and email/password auth
- **In-app feedback** form
- **Marketing site**: landing, About, Privacy, and a 15-post SEO/AEO **blog**

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Data / auth | Supabase (`@supabase/supabase-js`, `@supabase/ssr`) |
| Server state | TanStack Query |
| Fonts | Archivo + JetBrains Mono (`next/font`) |
| Hosting | Vercel |

## Project structure

```
app/
  (auth)/            Login, signup
  (app)/             Authenticated app: feed, stats, log, leaderboard,
                     profile, book/[id], user/[id], search, feedback, import
  onboarding/        Multi-step onboarding wizard
  blog/              Blog index + [slug] posts (static, with JSON-LD)
  about, privacy/    Marketing pages
  auth/callback/     Email-confirmation handler
components/          Reusable UI (AppShell, FeedCard, Avatar, Cover, ui/*,
                     and the Sticker* components for the Reader's Almanac)
lib/                 Business logic + data access, ported from the iOS app
                     (stats, streaks, goals, social, books, sessions, blog,
                     stickers, sticker-store, ...)
supabase/            CLI config, migrations (the schema), edge functions
content/blog/        Content-ops artifacts per keyword (link map, outline, article)
docs/                Repo assets (README screenshot)
proxy.ts            Supabase session refresh (Next 16 middleware convention)
```

Most of `lib/*` is ported directly from the iOS app's pure-TypeScript business
logic; the UI is rebuilt for the web.

## Getting started

**Prerequisites:** Node.js 20+ and a Supabase project.

```bash
npm install
```

Create `.env.local` with your Supabase credentials (Project Settings, then API):

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

Run the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Error tracking (optional)

Errors are reported to [Sentry](https://sentry.io) when `NEXT_PUBLIC_SENTRY_DSN`
is set; without it the SDK stays disabled, so local development sends nothing.
For readable stack traces in production, also set `SENTRY_AUTH_TOKEN`,
`SENTRY_ORG` and `SENTRY_PROJECT` in Vercel so the build uploads source maps.

## Backend setup

The schema lives in [`supabase/migrations/`](./supabase/migrations) and is
applied with the Supabase CLI (`supabase link`, then `supabase db push`). See
[`SETUP.md`](./SETUP.md) for the full steps, including regenerating
`lib/database.types.ts` after a schema change and configuring email
confirmation.

## Scripts

```bash
npm run dev        # start the dev server
npm run build      # production build
npm run start      # serve the production build
npm run lint       # eslint
npm run typecheck  # generate Next route types + tsc
npm test           # Vitest unit tests (lib/*.test.ts)
```

## Deployment

Deployed on Vercel at [versereading.com](https://versereading.com) and connected
to this GitHub repo, so pushes to `main` deploy automatically. The two
`NEXT_PUBLIC_SUPABASE_*` variables must be set in the Vercel project's
environment settings, plus the Sentry variables above to enable error tracking.

GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, and build on
every push and pull request.

## Content and SEO

The blog under `/blog` is statically generated with per-post metadata,
canonical URLs, Article and FAQPage structured data, and internal/external
links. The `content/blog/<slug>/` folders hold the research artifacts (link
map, outline, final article) used to produce each post.

## License

Proprietary. All rights reserved. See [`LICENSE`](./LICENSE).
