'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import {
  getBook,
  getUserBook,
  getSessionsForBook,
  updateBookStatus,
  getPrivateBookIds,
  setBookPrivacy,
  type UserBookStatus,
} from '@/lib/books';
import { formatVerses } from '@/lib/units';
import { timeAgo } from '@/lib/time';
import { Cover } from '@/components/Cover';

const STATUS_LABEL: Record<UserBookStatus, string> = {
  reading: 'Reading',
  finished: 'Finished',
  want_to_read: 'Want to read',
  abandoned: 'Abandoned',
};

function LockIcon({ open = false }: { open?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      {open ? <path d="M8 11V7a4 4 0 0 1 7.5-2" /> : <path d="M8 11V7a4 4 0 0 1 8 0v4" />}
    </svg>
  );
}

export default function BookPage() {
  const params = useParams<{ id: string }>();
  const bookId = params.id;
  const { user } = useAuth();
  const qc = useQueryClient();

  const book = useQuery({ queryKey: ['book', bookId], queryFn: () => getBook(bookId), enabled: !!bookId });
  const userBook = useQuery({
    queryKey: ['user-book', user?.id, bookId],
    queryFn: () => getUserBook(user!.id, bookId),
    enabled: !!user && !!bookId,
  });
  const sessions = useQuery({
    queryKey: ['book-sessions', user?.id, bookId],
    queryFn: () => getSessionsForBook(user!.id, bookId),
    enabled: !!user && !!bookId,
  });
  const privateIds = useQuery({
    queryKey: ['private-books', user?.id],
    queryFn: () => getPrivateBookIds(user!.id),
    enabled: !!user,
  });

  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const isPrivate = privateIds.data?.has(bookId) ?? false;

  const setStatus = async (status: UserBookStatus) => {
    if (!user) return;
    await updateBookStatus({ userId: user.id, bookId, status });
    qc.invalidateQueries({ queryKey: ['user-book', user.id, bookId] });
    qc.invalidateQueries({ queryKey: ['reading-books'] });
  };

  const togglePrivacy = async () => {
    if (!user) return;
    setPrivacyError(null);
    const next = !isPrivate;
    // Optimistically flip the cached set so the button responds immediately.
    qc.setQueryData<Set<string>>(['private-books', user.id], (old) => {
      const s = new Set(old ?? []);
      if (next) s.add(bookId);
      else s.delete(bookId);
      return s;
    });
    const res = await setBookPrivacy({ userId: user.id, bookId, isPrivate: next });
    if (!res.ok) {
      setPrivacyError(res.message);
      qc.invalidateQueries({ queryKey: ['private-books', user.id] });
    } else {
      // Private books drop out of followers' feeds; refresh those views.
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['profile-feed'] });
    }
  };

  if (book.isLoading) return <div className="h-40 animate-pulse rounded-[14px] bg-surface-2" />;
  if (!book.data) return <p className="text-muted">Book not found.</p>;

  const b = book.data;
  const ub = userBook.data;
  const current = ub?.current_page ?? 0;
  const pct = b.total_pages && b.total_pages > 0 ? Math.min(100, Math.round((current / b.total_pages) * 100)) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/feed" className="text-sm font-bold text-muted hover:text-ink">
        ← Back
      </Link>

      {/* Header */}
      <div className="mt-4 flex gap-4">
        <div className="w-24 shrink-0">
          <Cover url={b.cover_url} title={b.title} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black leading-tight tracking-tight text-ink">{b.title}</h1>
          <p className="mt-0.5 text-muted">{b.author}</p>
          {b.total_pages ? <p className="mt-1 text-sm text-faint">{b.total_pages} pages</p> : null}

          {pct != null ? (
            <div className="mt-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-ink">Page {current}</span>
                <span className="tabular text-muted">{pct}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent-ink" style={{ width: `${pct}%` }} />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Actions */}
      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href={`/log?book=${bookId}`}
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
        >
          Log a session
        </Link>
        {/* Reading / Want to read are manual; "finished" is earned by reaching
            the last page, so it is shown as a state, never a button. */}
        {(['reading', 'want_to_read'] as UserBookStatus[]).map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={
              'rounded-full border px-4 py-2.5 text-sm font-bold transition ' +
              (ub?.status === s ? 'border-accent-ink bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')
            }
          >
            {STATUS_LABEL[s]}
          </button>
        ))}
        {ub?.status === 'finished' ? (
          <span className="flex items-center gap-1.5 rounded-full border border-accent-ink bg-accent-soft px-4 py-2.5 text-sm font-bold text-ink">
            <span aria-hidden>✓</span> Finished
          </span>
        ) : null}
        <button
          onClick={togglePrivacy}
          aria-pressed={isPrivate}
          title={isPrivate ? 'Only you can see this book' : 'Hide this book from everyone else'}
          className={
            'flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-bold transition ' +
            (isPrivate ? 'border-ink bg-ink text-paper' : 'border-line bg-surface text-muted hover:text-ink')
          }
        >
          <LockIcon open={!isPrivate} />
          {isPrivate ? 'Private' : 'Make private'}
        </button>
      </div>
      <p className="mt-2 text-xs text-faint">
        {isPrivate
          ? 'This book is private. Your sessions and activity for it are hidden from everyone else.'
          : 'Reading activity for this book is visible to people who follow you.'}
      </p>
      {privacyError ? <p className="mt-1 text-xs font-medium text-down">Couldn&rsquo;t update: {privacyError}</p> : null}

      {/* Sessions */}
      <h2 className="mt-8 text-lg font-extrabold text-ink">Your sessions</h2>
      <div className="mt-3 space-y-2">
        {sessions.isLoading ? (
          <div className="h-16 animate-pulse rounded-xl bg-surface-2" />
        ) : sessions.data && sessions.data.length > 0 ? (
          sessions.data.map((s: Record<string, unknown>) => {
            const pages = (s.pages_read as number) ?? 0;
            const verses = s.verses as number | null;
            return (
              <div key={s.id as string} className="flex items-center justify-between rounded-xl border border-line bg-surface p-3">
                <div>
                  <div className="text-sm font-extrabold text-ink">
                    {pages > 0 ? `${pages} pages` : 'Session'}
                    {verses ? <span className="text-muted"> · {formatVerses(verses, { abbreviated: true })}</span> : null}
                  </div>
                  {s.note ? <div className="mt-0.5 line-clamp-1 text-sm text-muted">&ldquo;{s.note as string}&rdquo;</div> : null}
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular text-sm text-ink">{(s.duration_minutes as number) ?? 0}m</div>
                  <div className="micro-label mt-0.5 text-faint">{timeAgo(s.created_at as string)}</div>
                </div>
              </div>
            );
          })
        ) : (
          <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
            No sessions logged for this book yet.
          </p>
        )}
      </div>
    </div>
  );
}
