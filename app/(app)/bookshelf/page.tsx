'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getLibrary, getPrivateBookIds, type LibraryEntry, type UserBookStatus } from '@/lib/books';
import { Cover } from '@/components/Cover';

const SHELVES: { status: UserBookStatus; label: string }[] = [
  { status: 'reading', label: 'Reading' },
  { status: 'want_to_read', label: 'Want to read' },
  { status: 'finished', label: 'Finished' },
];

export default function BookshelfPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['library', user?.id],
    queryFn: () => getLibrary(user!.id),
    enabled: !!user,
  });
  const privateIds = useQuery({
    queryKey: ['private-books', user?.id],
    queryFn: () => getPrivateBookIds(user!.id),
    enabled: !!user,
  });

  const total = data?.length ?? 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-ink">Bookshelf</h1>
          <p className="mt-1 text-sm text-muted">
            {total} {total === 1 ? 'book' : 'books'} on your shelf
          </p>
        </div>
        <Link
          href="/import"
          className="shrink-0 rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2"
        >
          Import books
        </Link>
      </div>

      {isLoading ? (
        <div className="mt-8 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] animate-pulse rounded-md bg-surface-2" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState />
      ) : (
        <div className="mt-8 space-y-10">
          {SHELVES.map(({ status, label }) => {
            const books = (data ?? []).filter((e) => e.status === status);
            if (books.length === 0) return null;
            return (
              <section key={status}>
                <div className="flex items-baseline gap-2">
                  <h2 className="text-lg font-extrabold text-ink">{label}</h2>
                  <span className="tabular text-sm text-faint">{books.length}</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
                  {books.map((entry) => (
                    <BookTile key={entry.book_id} entry={entry} isPrivate={privateIds.data?.has(entry.book_id) ?? false} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BookTile({ entry, isPrivate }: { entry: LibraryEntry; isPrivate: boolean }) {
  const b = entry.book;
  const pct =
    entry.status === 'reading' && b.total_pages && entry.current_page
      ? Math.min(100, Math.round((entry.current_page / b.total_pages) * 100))
      : null;

  return (
    <Link href={`/book/${entry.book_id}`} className="group block">
      <div className="relative">
        <Cover url={b.cover_url} title={b.title} className="transition group-hover:opacity-90" />
        {isPrivate ? (
          <span
            className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-paper"
            title="Private"
            aria-label="Private"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </span>
        ) : null}
      </div>
      {pct != null ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" title={`${pct}%`}>
          <div className="h-full rounded-full bg-accent-ink" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      <p className="mt-2 line-clamp-2 text-sm font-bold leading-snug text-ink group-hover:text-accent-ink">
        {b.title}
      </p>
      {b.author ? <p className="line-clamp-1 text-xs text-muted">{b.author}</p> : null}
    </Link>
  );
}

function EmptyState() {
  return (
    <div className="mt-8 rounded-[14px] border border-dashed border-line bg-surface p-10 text-center">
      <p className="text-lg font-extrabold text-ink">Your shelf is empty</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        Import your Goodreads library or log a session to start building your shelf.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href="/import"
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
        >
          Import from Goodreads
        </Link>
        <Link
          href="/log"
          className="rounded-full border border-line px-5 py-2.5 text-sm font-bold text-ink transition hover:bg-surface-2"
        >
          Log a session
        </Link>
      </div>
    </div>
  );
}
