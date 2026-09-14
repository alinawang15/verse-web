import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About Verse: Strava for readers',
  description:
    'Verse is a social reading tracker that turns reading into a habit you can see. Learn what Verse is, why it exists, and how measuring in verses makes every format fair.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About Verse',
    description: 'What Verse is, and why it exists.',
    type: 'website',
  },
};

const PRINCIPLES = [
  {
    label: 'TRACKABLE',
    title: 'If you can see it, you keep it',
    body: 'A weekly total, a streak, a goal ring. Progress you can watch is progress you protect. Verse turns pages into numbers that pull you back to the book.',
  },
  {
    label: 'FAIR',
    title: 'Every format on one scale',
    body: 'A page is not a fixed unit. So Verse measures in verses, where one verse is 250 words. Paperback, Kindle, or audiobook, everyone races on the same scale.',
  },
  {
    label: 'SOCIAL',
    title: 'Reading, together',
    body: 'Reading has always been solitary, which is exactly why it is easy to quietly drop. Follow friends, prop their sessions, and climb a weekly leaderboard.',
  },
];

export default function AboutPage() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">Verse</Link>
        <nav className="flex items-center gap-2">
          <Link href="/blog" className="hidden rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2 sm:inline-block">Blog</Link>
          <Link href="/login" className="rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">Log in</Link>
          <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-paper transition hover:opacity-90">Get started</Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-6 pt-10 pb-16">
        <p className="micro-label mb-5 text-accent-ink">ABOUT VERSE</p>
        <h1 className="max-w-3xl text-4xl font-black leading-[1.02] tracking-tight text-ink sm:text-6xl">
          Reading deserves the same energy as everything else you track.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted">
          Verse is a social reading tracker. It is Strava for readers: log your sessions, keep a
          streak alive, and race your friends up a weekly leaderboard. The goal is simple, to help
          you read more of the books you actually want to read.
        </p>
      </section>

      {/* Why it exists */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-6 py-16">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
            <h2 className="text-3xl font-black tracking-tight text-ink">Why Verse exists</h2>
            <div className="space-y-4 text-[17px] leading-relaxed text-ink/90">
              <p>
                Most people do not stop reading because they dislike it. They stop because reading
                competes with a phone engineered to be effortless, and reading, done alone and
                untracked, quietly loses that fight.
              </p>
              <p>
                Every run has Strava. Every workout has a tracker. Those tools work because they make
                effort visible and a little bit social. Reading never had that. It stayed private,
                which made it easy to drift away from without noticing.
              </p>
              <p>
                We built Verse to give reading the same feedback loop. When you can see your streak,
                your weekly verses, and where you stand among friends, showing up gets easier. A page
                a day becomes a habit, and the habit becomes a stack of finished books.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Principles */}
      <section className="mx-auto w-full max-w-6xl px-6 py-16">
        <div className="grid gap-10 sm:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.label}>
              <p className="micro-label text-accent-ink">{p.label}</p>
              <h3 className="mt-3 text-xl font-extrabold tracking-tight text-ink">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* What is a verse */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-6 py-16">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-black tracking-tight text-ink">What is a verse?</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-ink/90">
                A verse is Verse&rsquo;s unit of reading: one verse equals 250 words. It exists because a
                page is not a fair measure. A large-print paperback page holds far fewer words than a
                dense hardcover, and an audiobook has no pages at all.
              </p>
              <p className="mt-4 text-[17px] leading-relaxed text-ink/90">
                By normalizing to words, Verse makes every edition and format directly comparable. Your
                goal, your stats, and your place on the leaderboard are honest, no matter how you read.
              </p>
            </div>
            <div className="flex items-center gap-4 rounded-2xl bg-ink p-8">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-accent text-3xl font-black text-accent-fg">=</span>
              <div>
                <div className="text-2xl font-black text-paper">
                  <span className="tabular text-accent">1 verse</span> = 250 words
                </div>
                <div className="mt-1 text-sm text-white/60">Same race, no matter the edition.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-6xl px-6 py-20 text-center">
        <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Start your reading streak today</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          Free to start. Import your Goodreads library in a couple of minutes and pick up right where
          you left off.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="rounded-full bg-accent px-6 py-3 text-base font-extrabold text-accent-fg transition hover:brightness-105">
            Get started free
          </Link>
          <Link href="/blog" className="rounded-full border border-line px-6 py-3 text-base font-bold text-ink transition hover:bg-surface-2">
            Read the blog
          </Link>
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <Link href="/" className="font-bold text-muted transition hover:text-ink">Verse</Link>
        <div className="flex gap-4">
          <Link href="/about" className="transition hover:text-ink">About</Link>
          <Link href="/blog" className="transition hover:text-ink">Blog</Link>
          <Link href="/login" className="transition hover:text-ink">Log in</Link>
        </div>
        <span>Built for people who read.</span>
      </footer>
    </main>
  );
}
