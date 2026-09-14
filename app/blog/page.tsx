import type { Metadata } from 'next';
import Link from 'next/link';
import { POSTS, formatPostDate } from '@/lib/blog';

export const metadata: Metadata = {
  title: 'The Verse Blog: reading habits, goals, and tracking',
  description:
    'Practical guides on building a daily reading habit, setting realistic reading goals, keeping a streak, and tracking your reading in 2026.',
  alternates: { canonical: '/blog' },
  openGraph: {
    title: 'The Verse Blog',
    description: 'Guides on reading habits, goals, streaks, and tracking your reading.',
    type: 'website',
  },
};

export default function BlogIndex() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">Verse</Link>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">Log in</Link>
          <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-paper transition hover:opacity-90">Get started</Link>
        </nav>
      </header>

      <section className="mx-auto w-full max-w-6xl px-6 pt-8 pb-20">
        <p className="micro-label mb-4 text-accent-ink">THE VERSE BLOG</p>
        <h1 className="text-4xl font-black tracking-tight text-ink sm:text-5xl">
          Read more, on purpose.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Practical, research-backed guides on building a reading habit that lasts, setting goals you
          will actually hit, and tracking your progress.
        </p>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {POSTS.map((p) => (
            <Link
              key={p.slug}
              href={`/blog/${p.slug}`}
              className="group rounded-[14px] border border-line bg-surface p-6 transition hover:border-faint"
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="micro-label rounded-full bg-accent-soft px-2 py-1 text-accent-ink">{p.tag}</span>
                <span className="text-faint">{p.readingTime}</span>
              </div>
              <h2 className="mt-3 text-xl font-extrabold leading-snug tracking-tight text-ink group-hover:text-accent-ink">
                {p.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{p.description}</p>
              <div className="micro-label mt-4 text-faint">{formatPostDate(p.date)}</div>
            </Link>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <Link href="/" className="font-bold text-muted transition hover:text-ink">Verse</Link>
        <span>Built for people who read.</span>
      </footer>
    </main>
  );
}
