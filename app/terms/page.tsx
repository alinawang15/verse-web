import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Terms of Service | Verse',
  description: 'The terms that govern your use of Verse.',
  alternates: { canonical: '/terms' },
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

export default function TermsPage() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">Verse</Link>
        <Link href="/" className="text-sm font-bold text-muted transition hover:text-ink">Home</Link>
      </header>

      <article className="mx-auto w-full max-w-3xl px-6 pt-6 pb-20">
        <p className="micro-label text-accent-ink">LEGAL</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight text-ink">Terms of Service</h1>
        <p className="mt-2 text-sm text-faint">Last updated: {UPDATED}</p>

        <p className="mt-6 text-[16px] leading-relaxed text-ink/90">
          These terms are an agreement between you and Verse (&ldquo;we&rdquo;, &ldquo;us&rdquo;), a
          social reading tracker. By creating an account or using Verse, you agree to these terms. If
          you do not agree, please do not use the service.
        </p>

        <Section title="Who can use Verse">
          <p>
            You must be at least 13 years old to use Verse. By using the service you confirm that you
            meet this requirement and that the information you provide is accurate. If you use Verse on
            behalf of an organization, you confirm you are authorized to accept these terms for it.
          </p>
        </Section>

        <Section title="Your account">
          <ul className="list-disc space-y-2 pl-6">
            <li>You are responsible for your account and for keeping your login credentials secure.</li>
            <li>You are responsible for the activity that happens under your account.</li>
            <li>You may sign in with an email and password or with a third-party provider such as Google. When you use a third-party provider, their terms also apply to that sign-in.</li>
            <li>Let us know promptly if you believe your account has been accessed without your permission.</li>
          </ul>
        </Section>

        <Section title="Acceptable use">
          <p>To keep Verse safe and useful for everyone, you agree not to:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li>Break the law, infringe others&rsquo; rights, or violate these terms.</li>
            <li>Harass, threaten, impersonate, or abuse other people.</li>
            <li>Post content that is unlawful, hateful, or harmful, or spam other users.</li>
            <li>Attempt to access accounts or data that are not yours, or probe, scan, or disrupt the service.</li>
            <li>Scrape, copy, or resell the service or its data without our permission, or use automated systems in a way that harms the service.</li>
          </ul>
        </Section>

        <Section title="Your content">
          <p>
            You keep ownership of the content you add to Verse, such as your reading notes, reviews,
            and profile details. You grant us a limited license to host, store, and display that
            content so we can operate the product, including showing your activity to other users as
            described in our{' '}
            <Link href="/privacy" className="font-semibold text-accent-ink underline underline-offset-2">Privacy Policy</Link>.
            You are responsible for the content you post and confirm you have the right to share it.
          </p>
        </Section>

        <Section title="Our content and trademarks">
          <p>
            The Verse name, logo, design, and software are owned by us and are protected by
            intellectual property laws. These terms do not give you any right to use our branding
            without our written permission. Book titles, covers, and related metadata belong to their
            respective owners.
          </p>
        </Section>

        <Section title="Third-party services">
          <p>
            Verse relies on third-party services, including Supabase for authentication and data
            storage, Google for optional sign-in, and Open Library for book search and cover images.
            Your use of those features may also be subject to the providers&rsquo; own terms, and we
            are not responsible for third-party services we do not control.
          </p>
        </Section>

        <Section title="Service changes and availability">
          <p>
            We are actively building Verse, so features may change, and the service is provided on an
            &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis. We do not guarantee that the
            service will always be uninterrupted, error free, or that your data will never be lost, and
            we encourage you to keep your own records of anything important.
          </p>
        </Section>

        <Section title="Limitation of liability">
          <p>
            To the fullest extent permitted by law, Verse is not liable for any indirect, incidental,
            or consequential damages, or for any loss of data or profits, arising from your use of the
            service. Nothing in these terms limits liability that cannot be limited under applicable
            law.
          </p>
        </Section>

        <Section title="Termination">
          <p>
            You may stop using Verse and delete your account at any time. We may suspend or end your
            access if you violate these terms or use the service in a way that could harm other users
            or the service. When your account ends, the sections of these terms that should survive,
            such as content ownership and liability, remain in effect.
          </p>
        </Section>

        <Section title="Changes to these terms">
          <p>
            We may update these terms as the product evolves. When we make material changes, we will
            update the date at the top of this page. Continuing to use Verse after changes take effect
            means you accept the updated terms.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            Questions about these terms? Send us a note through the in-app feedback form and we will
            get back to you.
          </p>
        </Section>
      </article>

      <footer className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <Link href="/" className="font-bold text-muted transition hover:text-ink">Verse</Link>
        <div className="flex gap-4">
          <Link href="/privacy" className="transition hover:text-ink">Privacy</Link>
          <Link href="/about" className="transition hover:text-ink">About</Link>
          <Link href="/blog" className="transition hover:text-ink">Blog</Link>
        </div>
      </footer>
    </main>
  );
}
