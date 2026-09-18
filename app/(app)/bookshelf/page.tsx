'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import {
  getLibrary,
  getPrivateBookIds,
  searchOpenLibrary,
  addToLibrary,
  coverUrl,
  type LibraryEntry,
  type UserBookStatus,
  type OpenLibraryResult,
} from '@/lib/books';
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
  const [adding, setAdding] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-ink">Bookshelf</h1>
          <p className="mt-1 text-sm text-muted">
            {total} {total === 1 ? 'book' : 'books'} on your shelf
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => setAdding(true)}
            className="rounded-full bg-accent px-4 py-2 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
          >
            Add book
          </button>
          <Link
            href="/import"
            className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:bg-surface-2"
          >
            Import
          </Link>
        </div>
      </div>

      {adding && user ? <AddBookModal userId={user.id} onClose={() => setAdding(false)} /> : null}

      {isLoading ? (
        <div className="mt-8 grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] animate-pulse rounded-md bg-surface-2" />
          ))}
        </div>
      ) : total === 0 ? (
        <EmptyState onAdd={() => setAdding(true)} />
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

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mt-8 rounded-[14px] border border-dashed border-line bg-surface p-10 text-center">
      <p className="text-lg font-extrabold text-ink">Your shelf is empty</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
        Search for a book to add it, or import your Goodreads library.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <button
          onClick={onAdd}
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
        >
          Add a book
        </button>
        <Link
          href="/import"
          className="rounded-full border border-line px-5 py-2.5 text-sm font-bold text-ink transition hover:bg-surface-2"
        >
          Import from Goodreads
        </Link>
      </div>
    </div>
  );
}

const ADD_STATUS: { value: UserBookStatus; label: string }[] = [
  { value: 'want_to_read', label: 'Want to read' },
  { value: 'reading', label: 'Reading' },
  { value: 'finished', label: 'Finished' },
];

function AddBookModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<UserBookStatus>('want_to_read');
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [addedKeys, setAddedKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const results = useQuery({
    queryKey: ['ol-search', debounced],
    queryFn: ({ signal }) => searchOpenLibrary(debounced, 12, signal),
    enabled: debounced.length >= 3,
    // Keep the last results on screen while the next query loads (no blank
    // flash), and cache each term so re-searching it is instant.
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });

  const add = async (r: OpenLibraryResult) => {
    setAddingKey(r.openLibraryKey);
    const res = await addToLibrary({ userId, book: r, status });
    setAddingKey(null);
    if (res) {
      setAddedKeys((s) => new Set(s).add(r.openLibraryKey));
      qc.invalidateQueries({ queryKey: ['library', userId] });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="mt-10 w-full max-w-lg rounded-2xl border border-line bg-paper p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-black tracking-tight text-ink">Add a book</h2>
          <button onClick={onClose} className="rounded-full px-2 text-xl leading-none text-muted transition hover:text-ink" aria-label="Close">
            ×
          </button>
        </div>

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title or author"
          className="mt-4 w-full rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none transition focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
        />

        <div className="mt-3 flex flex-wrap gap-2">
          {ADD_STATUS.map((s) => (
            <button
              key={s.value}
              onClick={() => setStatus(s.value)}
              className={
                'rounded-full border px-3 py-1.5 text-xs font-bold transition ' +
                (status === s.value ? 'border-accent-ink bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')
              }
            >
              {s.label}
            </button>
          ))}
          <span className="self-center text-xs text-faint">Add to this shelf</span>
        </div>

        <div
          className={
            'mt-4 max-h-[50vh] space-y-2 overflow-y-auto transition-opacity ' +
            (results.isFetching && !results.isLoading ? 'opacity-60' : '')
          }
        >
          {debounced.length < 3 ? (
            <p className="py-8 text-center text-sm text-faint">Type at least 3 characters to search.</p>
          ) : results.isLoading ? (
            <p className="py-8 text-center text-sm text-faint">Searching…</p>
          ) : results.data && results.data.length > 0 ? (
            results.data.map((r) => {
              const added = addedKeys.has(r.openLibraryKey);
              return (
                <div key={r.openLibraryKey} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
                  <div className="w-9 shrink-0">
                    <Cover url={coverUrl(r.coverId, 'S')} title={r.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-sm font-bold text-ink">{r.title}</p>
                    <p className="line-clamp-1 text-xs text-muted">{r.author}</p>
                  </div>
                  <button
                    onClick={() => add(r)}
                    disabled={added || addingKey === r.openLibraryKey}
                    className={
                      'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ' +
                      (added ? 'bg-surface-2 text-muted' : 'bg-ink text-paper hover:opacity-90 disabled:opacity-60')
                    }
                  >
                    {added ? 'Added' : addingKey === r.openLibraryKey ? 'Adding…' : 'Add'}
                  </button>
                </div>
              );
            })
          ) : (
            <p className="py-8 text-center text-sm text-faint">No results for &ldquo;{debounced}&rdquo;.</p>
          )}
        </div>
      </div>
    </div>
  );
}
