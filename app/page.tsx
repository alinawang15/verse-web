import Link from "next/link";
import { POSTS, formatPostDate } from "@/lib/blog";
import { SET, TIERS, TIER_ORDER } from "@/lib/stickers";
import { StickerStamp } from "@/components/StickerStamp";
import { StickerIcon } from "@/components/StickerIcon";

const STICKER_FAN = [
  { id: 5, rot: -13, dy: 10, z: 1 },
  { id: 7, rot: -6, dy: 2, z: 2 },
  { id: 10, rot: 0, dy: -6, z: 3 },
  { id: 15, rot: 7, dy: 2, z: 2 },
  { id: 16, rot: 13, dy: 10, z: 1 },
];

const STEPS = [
  {
    n: "01",
    title: "Log a session",
    body: "Hit the live timer or log manually. Verse records your pages, time, and pace the moment you close the book.",
    icon: "beetle",
    bg: "#F1F1EA",
    ink: "#7A7A6E",
  },
  {
    n: "02",
    title: "Keep your streak",
    body: "Read a little every day and watch your streak grow. Daily goals and milestone badges keep the habit alive.",
    icon: "tortoise",
    bg: "#FBEDE6",
    ink: "#8E2C12",
  },
  {
    n: "03",
    title: "Race your friends",
    body: "Follow friends, prop their sessions, and climb a weekly leaderboard. Reading, finally, a team sport.",
    icon: "crane",
    bg: "#FFF4DA",
    ink: "#8A6410",
  },
];

const FEATURES = [
  {
    label: "TRACK",
    title: "Every session, quantified",
    body: "Pages, time, and pace, captured automatically. A weekly total, an annual goal ring, and a heatmap of every page you have turned this year.",
  },
  {
    label: "COMPETE",
    title: "A weekly leaderboard",
    body: "Rankings against the friends you follow, refreshed every week. A little friendly competition does what willpower cannot.",
  },
  {
    label: "REFLECT",
    title: "Streaks and milestones",
    body: "Daily streaks, milestone badges, and personal records. The visible chain you do not want to break.",
  },
];

export default function Home() {
  const posts = POSTS.slice(0, 3);
  return (
    <main className="flex-1">
      {/* Nav */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <span className="text-xl font-black tracking-tight text-ink">Verse</span>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/about" className="hidden rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2 sm:inline-block">About</Link>
          <Link href="/blog" className="hidden rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2 sm:inline-block">Blog</Link>
          <Link href="/login" className="rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">Log in</Link>
          <Link href="/signup" className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-paper transition hover:opacity-90">Get started</Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-6 pt-12 pb-20 sm:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="micro-label mb-5 text-accent-ink">STRAVA FOR READERS</p>
            <h1 className="text-5xl font-black leading-[0.95] tracking-tight text-ink sm:text-6xl xl:text-7xl">
              Track pages.
              <br />
              Compete with{" "}
              <span className="relative whitespace-nowrap">
                <span className="absolute inset-x-0 bottom-1 h-4 -skew-y-1 bg-accent" aria-hidden />
                <span className="relative">friends.</span>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted">
              Verse turns reading into a habit you can see. Log sessions, keep your streak alive, and
              race your friends up the weekly leaderboard.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="rounded-full bg-accent px-6 py-3 text-base font-extrabold text-accent-fg shadow-sm transition hover:brightness-105">Start reading →</Link>
              <Link href="/about" className="rounded-full border border-line px-6 py-3 text-base font-bold text-ink transition hover:bg-surface-2">How it works</Link>
            </div>
          </div>

          {/* App preview */}
          <div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { value: "249", label: "PAGES THIS WEEK" },
                { value: "12", label: "DAY STREAK" },
                { value: "#3", label: "AMONG FRIENDS" },
              ].map((s) => (
                <div key={s.label} className="rounded-[14px] border border-line bg-surface p-4">
                  <div className="tabular text-2xl text-ink sm:text-3xl">{s.value}</div>
                  <div className="micro-label mt-2 text-faint">{s.label}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-line bg-surface p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <span className="micro-label text-muted">THIS WEEK · FRIENDS</span>
                <span className="micro-label rounded bg-accent px-1.5 py-0.5 text-accent-fg">LIVE</span>
              </div>
              {[
                { rank: 1, name: "Lena", v: 184, pct: 100 },
                { rank: 2, name: "Dev", v: 156, pct: 85 },
                { rank: 3, name: "You", v: 92, pct: 50, you: true },
                { rank: 4, name: "Sana", v: 68, pct: 37 },
              ].map((f) => (
                <div key={f.name} className={"flex items-center gap-3 rounded-lg px-2 py-2 " + (f.you ? "bg-accent-soft" : "")}>
                  <span className={"tabular w-4 text-sm " + (f.rank === 1 ? "text-accent-ink" : "text-muted")}>{f.rank}</span>
                  <div className="min-w-0 flex-1">
                    <div className={"text-sm font-extrabold " + (f.you ? "text-accent-ink" : "text-ink")}>{f.name}</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                      <div className={"h-full rounded-full " + (f.rank === 1 ? "bg-accent" : f.you ? "bg-accent-ink" : "bg-muted")} style={{ width: `${f.pct}%` }} />
                    </div>
                  </div>
                  <span className={"tabular text-sm " + (f.you ? "text-accent-ink" : "text-ink")}>{f.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Manifesto */}
      <section className="border-t border-line">
        <div className="mx-auto w-full max-w-4xl px-6 py-20 text-center sm:py-24">
          <h2 className="text-3xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl">
            You read alone.
            <br />
            <span className="text-accent-ink">You don&rsquo;t have to.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-muted">
            Every run has Strava. Every workout has a tracker. Your reading life deserves the same
            energy. Verse turns pages into progress you can see, share, and compete on.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-6 py-20">
          <p className="micro-label text-accent-ink">HOW IT WORKS</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-black tracking-tight text-ink sm:text-4xl">Three steps to a reading habit that sticks</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-line bg-paper p-6">
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-16 w-16 items-center justify-center rounded-2xl"
                    style={{ background: s.bg, color: s.ink }}
                  >
                    <StickerIcon icon={s.icon} className="h-11 w-11" />
                  </span>
                  <span className="tabular text-3xl text-accent-ink">{s.n}</span>
                </div>
                <h3 className="mt-5 text-xl font-extrabold tracking-tight text-ink">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Verse unit callout */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-6 px-6 py-16 text-center">
          <p className="micro-label text-accent-ink">SAME BOOK · SAME RACE · NO MATTER THE EDITION</p>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-2xl font-black text-accent-fg">=</span>
          <h2 className="max-w-2xl text-3xl font-black tracking-tight text-ink sm:text-4xl">
            <span className="tabular text-accent-ink">1 verse</span> = 250 words
          </h2>
          <p className="max-w-xl text-muted">
            We measure in verses, not pages. One verse is 250 words, whether you&rsquo;re on Kindle,
            paperback, or audiobook. Your friend with the large-print edition doesn&rsquo;t get a head
            start.{" "}
            <Link href="/about" className="font-bold text-accent-ink underline underline-offset-2">Learn more</Link>
          </p>
        </div>
      </section>

      {/* Sticker gacha */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2">
          <div>
            <p className="micro-label text-accent-ink">COLLECT AS YOU READ</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
              Every session you share earns a sticker
            </h2>
            <p className="mt-4 max-w-lg text-lg text-muted">
              Finish a reading session, share it, and open a pack from the Reader&rsquo;s Almanac. There
              are 16 stickers to collect across five rarities, and the rare ones show up more often the
              more you read and the longer your streak.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {TIER_ORDER.map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-sm font-bold text-ink">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: TIERS[k].color }} />
                  {TIERS[k].name}
                </span>
              ))}
            </div>
            <Link href="/signup" className="mt-8 inline-block rounded-full bg-accent px-6 py-3 text-base font-extrabold text-accent-fg transition hover:brightness-105">
              Start collecting →
            </Link>
          </div>

          {/* Fanned sticker spread */}
          <div className="flex justify-center overflow-x-auto py-6">
            <div className="flex items-center">
              {STICKER_FAN.map((f, i) => {
                const sticker = SET.find((s) => s.id === f.id)!;
                return (
                  <div
                    key={f.id}
                    className="shrink-0"
                    style={{ transform: `rotate(${f.rot}deg) translateY(${f.dy}px)`, marginLeft: i === 0 ? 0 : -36, zIndex: f.z }}
                  >
                    <StickerStamp sticker={sticker} width={150} notch="var(--color-surface)" />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="micro-label text-accent-ink">READING, TOGETHER</p>
          <h2 className="mt-3 text-3xl font-black leading-[1.05] tracking-tight text-ink sm:text-4xl">
            Your friends are reading without you
          </h2>
          <p className="mt-4 text-lg text-muted">
            See what they&rsquo;re into. Prop their sessions. Climb the weekly leaderboard. Break your
            streak and they&rsquo;ll know. The best accountability partner is a little friendly
            competition.
          </p>
        </div>
        <div className="mt-12 grid gap-10 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.label} className="rounded-2xl border border-line bg-surface p-6">
              <p className="micro-label text-accent-ink">{f.label}</p>
              <h3 className="mt-3 text-xl font-extrabold tracking-tight text-ink">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* From the blog */}
      <section className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="flex items-end justify-between">
          <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">From the blog</h2>
          <Link href="/blog" className="text-sm font-bold text-accent-ink transition hover:underline">All posts →</Link>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-3">
          {posts.map((p) => (
            <Link key={p.slug} href={`/blog/${p.slug}`} className="group rounded-[14px] border border-line bg-surface p-5 transition hover:border-faint">
              <div className="flex items-center gap-2 text-xs">
                <span className="micro-label rounded-full bg-accent-soft px-2 py-1 text-accent-ink">{p.tag}</span>
                <span className="text-faint">{p.readingTime}</span>
              </div>
              <h3 className="mt-3 text-lg font-extrabold leading-snug tracking-tight text-ink group-hover:text-accent-ink">{p.title}</h3>
              <div className="micro-label mt-4 text-faint">{formatPostDate(p.date)}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto w-full max-w-6xl px-6 pb-20">
        <div className="rounded-3xl bg-ink px-6 py-16 text-center">
          <h2 className="text-3xl font-black tracking-tight text-paper sm:text-4xl">Start your reading streak today</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/70">Free to start. Import your Goodreads library in a couple of minutes and pick up right where you left off.</p>
          <Link href="/signup" className="mt-7 inline-block rounded-full bg-accent px-7 py-3.5 text-base font-extrabold text-accent-fg transition hover:brightness-105">Get started free</Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-lg font-black tracking-tight text-ink">Verse</span>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-muted">
            <Link href="/about" className="transition hover:text-ink">About</Link>
            <Link href="/blog" className="transition hover:text-ink">Blog</Link>
            <Link href="/login" className="transition hover:text-ink">Log in</Link>
            <Link href="/signup" className="transition hover:text-ink">Get started</Link>
            <Link href="/privacy" className="transition hover:text-ink">Privacy</Link>
            <Link href="/terms" className="transition hover:text-ink">Terms</Link>
          </nav>
          <span className="text-sm text-faint">Built for people who read.</span>
        </div>
      </footer>
    </main>
  );
}
