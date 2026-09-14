import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { POSTS, getPost, formatPostDate, type Block } from '@/lib/blog';

export function generateStaticParams() {
  return POSTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  return {
    title: `${post.title} | Verse`,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      type: 'article',
      publishedTime: post.date,
    },
  };
}

function Content({ block }: { block: Block }) {
  if (block.type === 'h2') return <h2 className="mt-8 text-2xl font-black tracking-tight text-ink">{block.text}</h2>;
  if (block.type === 'ul')
    return (
      <ul className="mt-4 list-disc space-y-2 pl-6 text-[17px] leading-relaxed text-ink/90">
        {block.items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    );
  if (block.type === 'table')
    return (
      <div className="mt-6 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b-2 border-line">
              {block.headers.map((h, i) => (
                <th key={i} className={'py-2 pr-4 font-extrabold text-ink ' + (i === 0 ? '' : 'text-center')}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, r) => (
              <tr key={r} className="border-b border-line">
                {row.map((cell, c) => (
                  <td key={c} className={'py-2.5 pr-4 align-top ' + (c === 0 ? 'font-bold text-ink' : 'text-center text-muted')}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return <p className="mt-4 text-[17px] leading-relaxed text-ink/90">{block.text}</p>;
}

export default async function BlogPost({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const site = 'https://verse.app'; // update to your production domain
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.date,
    author: { '@type': 'Organization', name: 'Verse' },
    publisher: { '@type': 'Organization', name: 'Verse' },
    mainEntityOfPage: `${site}/blog/${post.slug}`,
  };
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <main className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">Verse</Link>
        <Link href="/blog" className="text-sm font-bold text-muted transition hover:text-ink">All posts</Link>
      </header>

      <article className="mx-auto w-full max-w-3xl px-6 pt-6 pb-20">
        <div className="flex items-center gap-2 text-xs">
          <span className="micro-label rounded-full bg-accent-soft px-2 py-1 text-accent-ink">{post.tag}</span>
          <span className="text-faint">{formatPostDate(post.date)} · {post.readingTime}</span>
        </div>
        <h1 className="mt-4 text-4xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl">{post.title}</h1>

        {/* Concise answer block (good for featured snippets / AEO) */}
        <div className="mt-6 rounded-[14px] border-l-4 border-accent-ink bg-accent-soft/50 p-4">
          <p className="text-[17px] font-semibold leading-relaxed text-ink">{post.answer}</p>
        </div>

        <div className="mt-4">
          {post.body.map((block, i) => (
            <Content key={i} block={block} />
          ))}
        </div>

        {/* FAQ */}
        <section className="mt-12">
          <h2 className="text-2xl font-black tracking-tight text-ink">Frequently asked questions</h2>
          <div className="mt-4 divide-y divide-line">
            {post.faq.map((f, i) => (
              <div key={i} className="py-4">
                <h3 className="text-lg font-extrabold text-ink">{f.q}</h3>
                <p className="mt-2 text-[17px] leading-relaxed text-ink/90">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <div className="mt-12 rounded-2xl bg-ink p-8 text-center">
          <h2 className="text-2xl font-black tracking-tight text-paper">Start your reading streak today</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/70">
            Verse turns reading into a habit you can see. Log sessions, keep your streak alive, and
            race your friends up the weekly leaderboard.
          </p>
          <Link href="/signup" className="mt-5 inline-block rounded-full bg-accent px-6 py-3 text-base font-extrabold text-accent-fg transition hover:brightness-105">
            Get started free
          </Link>
        </div>
      </article>

      <footer className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 py-10 text-sm text-faint">
        <Link href="/blog" className="font-bold text-muted transition hover:text-ink">The Verse Blog</Link>
        <Link href="/" className="transition hover:text-ink">Home</Link>
      </footer>
    </main>
  );
}
