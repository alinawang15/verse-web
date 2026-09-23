import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy | Verse',
  description: 'How Verse collects, uses, and protects your data.',
  alternates: { canonical: '/privacy' },
};

const UPDATED = 'September 2026';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-black tracking-tight text-ink">{title}</h2>
      <div className="mt-3 space-y-3 text-[16px] leading-relaxed text-ink/90">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">Verse</Link>
        <Link href="/" className="text-sm font-bold text-muted transition hover:text-ink">Home</Link>
      </header>

      <article className="mx-auto w-full max-w-3xl px-6 pt-6 pb-20">
        <p className="micro-label text-accent-ink">LEGAL</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight text-ink">Privacy Policy</h1>
        <p className="mt-2 text-sm text-faint">Last updated: {UPDATED}</p>

        <p className="mt-6 text-[16px] leading-relaxed text-ink/90">
          Verse (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a social reading tracker. This policy explains what
          information we collect, why we collect it, and the choices you have. We aim to collect as
          little as possible and to never sell your data.
        </p>

        <Section title="Information we collect">
          <p>We collect only what we need to run the product:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li><strong className="font-bold text-ink">Account information:</strong> your email address, username, display name, and any bio or avatar you choose to add.</li>
            <li><strong className="font-bold text-ink">Reading data:</strong> the books you add, the reading sessions you log (pages, time, format, notes, ratings), your streaks, goals, and stats.</li>
            <li><strong className="font-bold text-ink">Social activity:</strong> who you follow, the props and comments you give, and the activity that appears in your feed.</li>
            <li><strong className="font-bold text-ink">Feedback:</strong> any messages you send us through the in-app feedback form.</li>
            <li><strong className="font-bold text-ink">Basic technical data:</strong> standard information such as your device type and general usage needed to keep the service secure and working.</li>
          </ul>
          <p>We do not knowingly collect precise location data or sensitive personal information, and we do not run third-party advertising trackers.</p>
        </Section>

        <Section title="How we use your information">
          <ul className="list-disc space-y-2 pl-6">
            <li>To provide the core product: tracking your reading, streaks, goals, stats, and leaderboard.</li>
            <li>To power social features, such as showing your activity to friends you have connected with.</li>
            <li>To keep your account secure and authenticate you when you log in.</li>
            <li>To respond to feedback and support requests, and to improve the product.</li>
          </ul>
        </Section>

        <Section title="What other people can see">
          <p>
            Verse is social by design. Your profile, reading activity, stats, and leaderboard standing
            can be visible to other Verse users, particularly people who follow you or whom you follow.
            Session notes you write may appear in your feed. If you would prefer something stay private,
            do not add it to a public field or a shared session note.
          </p>
        </Section>

        <Section title="Service providers we use">
          <p>We rely on a small number of trusted providers to operate Verse:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li><strong className="font-bold text-ink">Supabase</strong> hosts our database and handles authentication. Your account and reading data are stored there.</li>
            <li><strong className="font-bold text-ink">Open Library</strong> is queried to search for books and cover images when you add a title.</li>
            <li><strong className="font-bold text-ink">Google Fonts</strong> serves the typefaces used on the site.</li>
            <li><strong className="font-bold text-ink">Sentry</strong> receives crash and error reports so we can fix bugs. Reports include technical details about the error and your browser, the page you were on, and your account ID, but not your email address.</li>
            <li>Our hosting provider serves the website itself.</li>
          </ul>
          <p>These providers process data only to provide their service to us, and we do not sell your personal information to anyone.</p>
        </Section>

        <Section title="Cookies and sessions">
          <p>
            We use cookies and similar browser storage strictly to keep you signed in and to remember
            basic preferences. We do not use advertising or cross-site tracking cookies.
          </p>
        </Section>

        <Section title="Data retention and deletion">
          <p>
            We keep your data for as long as your account is active. You can delete your account at any
            time, and you can ask us to remove your data by contacting us. When you delete your account,
            your reading data is removed from our active systems.
          </p>
        </Section>

        <Section title="Your rights">
          <p>
            Depending on where you live, you may have rights to access, correct, export, or delete your
            personal data. To exercise any of these, reach out through the in-app feedback form or the
            contact below and we will help.
          </p>
        </Section>

        <Section title="Children">
          <p>Verse is not directed at children under 13, and we do not knowingly collect data from them.</p>
        </Section>

        <Section title="Changes to this policy">
          <p>
            We may update this policy as the product evolves. When we make material changes, we will
            update the date at the top of this page.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions about privacy? Send us a note through the in-app feedback form, and we will get
            back to you.
          </p>
        </Section>
      </article>

      <footer className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <Link href="/" className="font-bold text-muted transition hover:text-ink">Verse</Link>
        <div className="flex gap-4">
          <Link href="/terms" className="transition hover:text-ink">Terms</Link>
          <Link href="/about" className="transition hover:text-ink">About</Link>
          <Link href="/blog" className="transition hover:text-ink">Blog</Link>
        </div>
      </footer>
    </main>
  );
}
