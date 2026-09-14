import Link from "next/link";

const FEATURES = [
  {
    label: "TRACK",
    title: "Log every reading session",
    body: "Pages, time, pace — captured the moment you close the book. Your whole reading life, quantified.",
  },
  {
    label: "COMPETE",
    title: "Climb the leaderboard",
    body: "Weekly rankings against the friends you follow. Reading, finally, a team sport.",
  },
  {
    label: "REFLECT",
    title: "Build an unbroken streak",
    body: "Daily streaks, annual goals, and a heatmap of every page you've turned this year.",
  },
];

const STATS = [
  { value: "249", label: "PAGES THIS WEEK" },
  { value: "12", label: "DAY STREAK" },
  { value: "#3", label: "AMONG FRIENDS" },
];

export default function Home() {
  return (
    <main className="flex-1">
      {/* Nav */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <span className="text-xl font-black tracking-tight text-ink">Verse</span>
        <nav className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-paper transition hover:opacity-90"
          >
            Get started
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto w-full max-w-5xl px-6 pt-16 pb-20 sm:pt-24">
        <p className="micro-label mb-5 text-accent-ink">STRAVA FOR READERS</p>
        <h1 className="max-w-3xl text-5xl font-black leading-[0.95] tracking-tight text-ink sm:text-7xl">
          Track pages.
          <br />
          Compete with{" "}
          <span className="relative whitespace-nowrap">
            <span className="absolute inset-x-0 bottom-1 h-4 -skew-y-1 bg-accent" aria-hidden />
            <span className="relative">friends.</span>
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Verse turns reading into a habit you can see. Log sessions, keep your
          streak alive, and race your friends up the weekly leaderboard.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link
            href="/signup"
            className="rounded-full bg-accent px-6 py-3 text-base font-extrabold text-accent-fg shadow-sm transition hover:brightness-105"
          >
            Start reading →
          </Link>
          <Link
            href="/login"
            className="rounded-full border border-line px-6 py-3 text-base font-bold text-ink transition hover:bg-surface-2"
          >
            I have an account
          </Link>
        </div>

        {/* Stat strip */}
        <div className="mt-16 grid max-w-2xl grid-cols-3 gap-4">
          {STATS.map((s) => (
            <div key={s.label} className="rounded-[14px] border border-line bg-surface p-5">
              <div className="tabular text-3xl text-ink sm:text-4xl">{s.value}</div>
              <div className="micro-label mt-2 text-faint">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-line bg-surface">
        <div className="mx-auto grid w-full max-w-5xl gap-10 px-6 py-20 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.label}>
              <p className="micro-label text-accent-ink">{f.label}</p>
              <h3 className="mt-3 text-xl font-extrabold tracking-tight text-ink">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <span className="font-bold text-muted">Verse</span>
        <span>Built for people who read.</span>
      </footer>
    </main>
  );
}
