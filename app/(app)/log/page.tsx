'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import {
  searchOpenLibrary,
  getLoggableBooks,
  addToLibrary,
  coverUrl,
  type OpenLibraryResult,
  type LibraryEntry,
} from '@/lib/books';
import { logSession, makeClientId, type SessionFormat } from '@/lib/sessions';
import { useReadingTimer, formatElapsed, elapsedMinutes } from '@/lib/useReadingTimer';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Cover } from '@/components/Cover';
import { useQueryParam } from '@/lib/useQueryParam';

const FORMATS: SessionFormat[] = ['paperback', 'hardcover', 'kindle', 'audiobook', 'pdf'];

export default function LogPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [mode, setMode] = useState<'timer' | 'manual'>('timer');
  // Deep link from a book page: /log?book=<id> pre-selects that book.
  const bookParam = useQueryParam('book');

  const onLogged = () => {
    qc.invalidateQueries({ queryKey: ['feed'] });
    qc.invalidateQueries({ queryKey: ['reading-books'] });
    router.push('/feed');
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tight text-ink">Log a session</h1>
        <div className="flex rounded-full border border-line bg-surface p-1 text-sm font-bold">
          <button
            onClick={() => setMode('timer')}
            className={'rounded-full px-3 py-1.5 transition ' + (mode === 'timer' ? 'bg-ink text-paper' : 'text-muted')}
          >
            Timer
          </button>
          <button
            onClick={() => setMode('manual')}
            className={'rounded-full px-3 py-1.5 transition ' + (mode === 'manual' ? 'bg-ink text-paper' : 'text-muted')}
          >
            Manual
          </button>
        </div>
      </div>

      {mode === 'timer' ? (
        <TimerFlow userId={user?.id} bookParam={bookParam} onLogged={onLogged} onSwitchManual={() => setMode('manual')} />
      ) : (
        <ManualFlow userId={user?.id} bookParam={bookParam} onLogged={onLogged} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Timer flow */

function TimerFlow({
  userId,
  onLogged,
  onSwitchManual,
  bookParam,
}: {
  userId: string | undefined;
  onLogged: () => void;
  onSwitchManual: () => void;
  bookParam: string | null;
}) {
  const reading = useQuery({
    queryKey: ['reading-books', userId],
    queryFn: () => getLoggableBooks(userId!),
    enabled: !!userId,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const timer = useReadingTimer();
  const [completing, setCompleting] = useState(false);

  const books = useMemo(() => reading.data ?? [], [reading.data]);
  const selected = useMemo(
    () => books.find((b) => b.book_id === (selectedId ?? bookParam)) ?? books[0] ?? null,
    [books, selectedId, bookParam]
  );

  if (reading.isLoading) {
    return <p className="mt-8 text-sm text-muted">Loading your shelf…</p>;
  }

  if (books.length === 0) {
    return (
      <div className="mt-8 rounded-[14px] border border-dashed border-line bg-surface p-10 text-center">
        <p className="text-lg font-extrabold text-ink">Nothing on your shelf yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
          The live timer runs against a book you&rsquo;re reading. Add one with manual log and its
          Open Library search.
        </p>
        <button
          onClick={onSwitchManual}
          className="mt-5 rounded-full bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-fg transition hover:brightness-105"
        >
          Add a book
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6">
      {/* Book selector */}
      <p className="micro-label mb-3 text-faint">ON YOUR SHELF</p>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {books.map((entry) => {
          const active = selected?.book_id === entry.book_id;
          return (
            <button
              key={entry.book_id}
              onClick={() => timer.state === 'idle' && setSelectedId(entry.book_id)}
              disabled={timer.state !== 'idle'}
              className={
                'w-20 shrink-0 rounded-lg border-2 p-1 transition disabled:opacity-60 ' +
                (active ? 'border-accent-ink' : 'border-transparent hover:border-line')
              }
            >
              <Cover url={entry.book.cover_url} title={entry.book.title} />
              <div className="mt-1 line-clamp-2 text-[11px] font-bold leading-tight text-ink">
                {entry.book.title}
              </div>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="mt-2 text-sm text-muted">
          {selected.book.total_pages
            ? `On page ${selected.current_page} of ${selected.book.total_pages}`
            : `On page ${selected.current_page}`}
        </div>
      ) : null}

      {/* Timer */}
      <div className="mt-8 flex flex-col items-center py-6">
        <div className="tabular text-[64px] leading-none text-ink sm:text-[84px]" style={{ letterSpacing: '-0.04em' }}>
          {formatElapsed(timer.elapsedMs)}
        </div>
        <div className="micro-label mt-3 text-faint">
          {timer.state === 'running' ? 'READING' : timer.state === 'paused' ? 'PAUSED' : 'READY'}
        </div>

        <div className="mt-8">
          {timer.state === 'idle' ? (
            <button
              onClick={() => selected && timer.start()}
              className="flex items-center gap-2 rounded-full bg-accent px-8 py-4 text-lg font-extrabold text-accent-fg shadow-sm transition hover:brightness-105"
            >
              <PlayIcon /> Start reading
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={() => timer.reset()}
                className="rounded-full border border-line bg-surface px-5 py-3.5 font-bold text-muted transition hover:bg-surface-2"
              >
                Cancel
              </button>
              {timer.state === 'running' ? (
                <button
                  onClick={() => timer.pause()}
                  className="flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-3.5 font-bold text-ink transition hover:bg-surface-2"
                >
                  <PauseIcon /> Pause
                </button>
              ) : (
                <button
                  onClick={() => timer.resume()}
                  className="flex items-center gap-2 rounded-full border border-accent-ink bg-accent-soft px-5 py-3.5 font-bold text-ink transition hover:brightness-105"
                >
                  <PlayIcon /> Resume
                </button>
              )}
              <button
                onClick={() => {
                  timer.pause();
                  setCompleting(true);
                }}
                className="rounded-full bg-accent px-6 py-3.5 text-lg font-extrabold text-accent-fg transition hover:brightness-105"
              >
                Finish
              </button>
            </div>
          )}
        </div>
      </div>

      {timer.state === 'idle' ? (
        <div className="text-center">
          <button onClick={onSwitchManual} className="text-sm font-bold text-muted underline underline-offset-2 hover:text-ink">
            Log without timer
          </button>
        </div>
      ) : null}

      {completing && selected ? (
        <CompletionModal
          entry={selected}
          durationMinutes={elapsedMinutes(timer.elapsedMs)}
          onClose={() => {
            setCompleting(false);
            timer.resume();
          }}
          onSaved={() => {
            timer.reset();
            onLogged();
          }}
        />
      ) : null}
    </div>
  );
}

function CompletionModal({
  entry,
  durationMinutes,
  onClose,
  onSaved,
}: {
  entry: LibraryEntry;
  durationMinutes: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const total = entry.book.total_pages ?? null;
  const [endPage, setEndPage] = useState(String(entry.current_page + 1));
  const [format, setFormat] = useState<SessionFormat>('paperback');
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One idempotency key per form, reused across retries of the same session.
  const [clientId] = useState(makeClientId);

  const endInt = parseInt(endPage, 10);
  const pages = Number.isFinite(endInt) ? endInt - entry.current_page : null;
  const canSubmit = Number.isFinite(endInt) && endInt > entry.current_page && !saving;

  const submit = async () => {
    setSaving(true);
    setError(null);
    const res = await logSession({
      clientId,
      bookId: entry.book_id,
      startPage: entry.current_page,
      endPage: endInt,
      durationMinutes,
      format,
      note: note || null,
      rating: rating || null,
      isLive: true,
    });
    if (!res.ok) {
      setError(res.message);
      setSaving(false);
      return;
    }
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-paper p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-black tracking-tight text-ink">Finish session</h2>
          <button onClick={onClose} className="text-2xl text-faint hover:text-ink" aria-label="Close">
            ×
          </button>
        </div>
        <p className="mt-1 truncate text-sm text-muted">{entry.book.title}</p>

        <div className="mt-4 flex items-center justify-between rounded-lg bg-surface-2 px-4 py-3">
          <span className="micro-label text-faint">TIME READ</span>
          <span className="tabular text-lg text-ink">{durationMinutes} min</span>
        </div>

        <div className="mt-4">
          <TextField
            label={total ? `END PAGE (OF ${total})` : 'END PAGE'}
            type="number"
            inputMode="numeric"
            value={endPage}
            onChange={(e) => setEndPage(e.target.value)}
            autoFocus
          />
        </div>

        <div className="mt-4">
          <p className="micro-label mb-2 text-faint">FORMAT</p>
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((f) => (
              <button
                key={f}
                onClick={() => setFormat(f)}
                className={
                  'rounded-full border px-3.5 py-1.5 text-sm font-bold capitalize transition ' +
                  (format === f ? 'border-accent-ink bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')
                }
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <p className="micro-label mb-2 text-faint">RATING (OPTIONAL)</p>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setRating(n === rating ? 0 : n)}
                className={'text-2xl transition ' + (n <= rating ? '' : 'opacity-30 hover:opacity-60')}
                aria-label={`${n}`}
              >
                🔥
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <p className="micro-label mb-2 text-faint">NOTE (OPTIONAL)</p>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="What stood out?"
            className="w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
          />
        </div>

        {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

        <Button fullWidth loading={saving} disabled={!canSubmit} onClick={submit} className="mt-5">
          {pages && pages > 0 ? `Save · ${pages} pages` : 'Save session'}
        </Button>
      </div>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

/* --------------------------------------------------------------- Manual flow */

type Selected = {
  bookId?: string;
  title: string;
  author: string;
  coverUrl: string | null;
  totalPages: number | null;
  olResult?: OpenLibraryResult;
};

function ManualFlow({ userId, onLogged, bookParam }: { userId: string | undefined; onLogged: () => void; bookParam: string | null }) {
  const [picked, setPicked] = useState<Selected | null>(null);
  const [leftDeepLink, setLeftDeepLink] = useState(false);
  const loggable = useQuery({
    queryKey: ['reading-books', userId],
    queryFn: () => getLoggableBooks(userId!),
    enabled: !!userId && !!bookParam,
  });

  // Pre-select the deep-linked book so the form opens straight away, until the
  // reader backs out to pick a different one.
  const deepLinked = useMemo((): Selected | null => {
    if (!bookParam || leftDeepLink) return null;
    const e = loggable.data?.find((b) => b.book_id === bookParam);
    return e
      ? { bookId: e.book_id, title: e.book.title, author: e.book.author, coverUrl: e.book.cover_url, totalPages: e.book.total_pages }
      : null;
  }, [bookParam, leftDeepLink, loggable.data]);
  const selected = picked ?? deepLinked;

  const back = () => {
    setPicked(null);
    setLeftDeepLink(true);
  };

  return !selected ? (
    <BookPicker userId={userId} onPick={setPicked} />
  ) : (
    <SessionForm selected={selected} userId={userId!} onBack={back} onLogged={onLogged} />
  );
}

function BookPicker({
  userId,
  onPick,
}: {
  userId: string | undefined;
  onPick: (s: Selected) => void;
}) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  const reading = useQuery({
    queryKey: ['reading-books', userId],
    queryFn: () => getLoggableBooks(userId!),
    enabled: !!userId,
  });

  const results = useQuery({
    queryKey: ['ol-search', debounced],
    queryFn: ({ signal }) => searchOpenLibrary(debounced, 12, signal),
    enabled: debounced.length >= 3,
  });

  return (
    <div className="mt-6">
      <p className="micro-label mb-2 text-faint">WHAT ARE YOU READING?</p>
      <TextField placeholder="Search by title or author…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />

      {debounced.length < 3 && reading.data && reading.data.length > 0 ? (
        <div className="mt-6">
          <p className="micro-label mb-3 text-faint">ON YOUR SHELF</p>
          <div className="space-y-2">
            {reading.data.map((entry) => (
              <BookRow
                key={entry.book_id}
                title={entry.book.title}
                author={entry.book.author}
                cover={entry.book.cover_url}
                onClick={() =>
                  onPick({
                    bookId: entry.book_id,
                    title: entry.book.title,
                    author: entry.book.author,
                    coverUrl: entry.book.cover_url,
                    totalPages: entry.book.total_pages,
                  })
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {debounced.length >= 3 ? (
        <div className="mt-4 space-y-2">
          {results.isLoading ? (
            <p className="text-sm text-muted">Searching…</p>
          ) : results.data && results.data.length > 0 ? (
            results.data.map((r) => (
              <BookRow
                key={r.openLibraryKey}
                title={r.title}
                author={r.author}
                cover={coverUrl(r.coverId, 'S')}
                onClick={() =>
                  onPick({
                    title: r.title,
                    author: r.author,
                    coverUrl: coverUrl(r.coverId),
                    totalPages: r.totalPages,
                    olResult: r,
                  })
                }
              />
            ))
          ) : (
            <p className="text-sm text-muted">No matches. Try a different search.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function BookRow({
  title,
  author,
  cover,
  onClick,
}: {
  title: string;
  author: string;
  cover: string | null;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-2.5 text-left transition hover:border-faint"
    >
      <div className="w-9 shrink-0">
        <Cover url={cover} title={title} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-extrabold text-ink">{title}</div>
        <div className="truncate text-sm text-muted">{author}</div>
      </div>
    </button>
  );
}

function SessionForm({
  selected,
  userId,
  onBack,
  onLogged,
}: {
  selected: Selected;
  userId: string;
  onBack: () => void;
  onLogged: () => void;
}) {
  const [startPage, setStartPage] = useState('');
  const [endPage, setEndPage] = useState('');
  const [minutes, setMinutes] = useState('');
  const [format, setFormat] = useState<SessionFormat>('paperback');
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One idempotency key per form, reused across retries of the same session.
  const [clientId] = useState(makeClientId);

  const pagesRead = useMemo(() => {
    const s = parseInt(startPage, 10);
    const e = parseInt(endPage, 10);
    return Number.isFinite(s) && Number.isFinite(e) ? e - s : null;
  }, [startPage, endPage]);

  const mins = parseInt(minutes, 10);
  const canSubmit = Number.isFinite(mins) && mins > 0 && pagesRead != null && pagesRead > 0 && !saving;

  const submit = async () => {
    setSaving(true);
    setError(null);

    let bookId = selected.bookId;
    if (!bookId && selected.olResult) {
      const added = await addToLibrary({ userId, book: selected.olResult, status: 'reading' });
      bookId = added?.book.id;
    }
    if (!bookId) {
      setError('Could not save that book. Try again.');
      setSaving(false);
      return;
    }

    const res = await logSession({
      clientId,
      bookId,
      startPage: parseInt(startPage, 10),
      endPage: parseInt(endPage, 10),
      durationMinutes: mins,
      format,
      note: note || null,
      rating: rating || null,
    });

    if (!res.ok) {
      setError(res.message);
      setSaving(false);
      return;
    }
    onLogged();
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-3 rounded-[14px] border border-line bg-surface p-3">
        <div className="w-11 shrink-0">
          <Cover url={selected.coverUrl} title={selected.title} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">{selected.title}</div>
          <div className="truncate text-sm text-muted">{selected.author}</div>
        </div>
        <button onClick={onBack} className="text-xs font-bold text-faint hover:text-ink">
          Change
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <TextField label="START PAGE" type="number" inputMode="numeric" placeholder="0" value={startPage} onChange={(e) => setStartPage(e.target.value)} />
        <TextField
          label="END PAGE"
          type="number"
          inputMode="numeric"
          placeholder={selected.totalPages ? String(selected.totalPages) : '-'}
          value={endPage}
          onChange={(e) => setEndPage(e.target.value)}
        />
      </div>

      <div className="mt-3">
        <TextField label="MINUTES READ" type="number" inputMode="numeric" placeholder="30" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </div>

      <div className="mt-4">
        <p className="micro-label mb-2 text-faint">FORMAT</p>
        <div className="flex flex-wrap gap-2">
          {FORMATS.map((f) => (
            <button
              key={f}
              onClick={() => setFormat(f)}
              className={
                'rounded-full border px-3.5 py-1.5 text-sm font-bold capitalize transition ' +
                (format === f ? 'border-accent-ink bg-accent-soft text-ink' : 'border-line bg-surface text-muted hover:text-ink')
              }
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="micro-label mb-2 text-faint">RATING (OPTIONAL)</p>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => setRating(n === rating ? 0 : n)}
              className={'text-2xl transition ' + (n <= rating ? '' : 'opacity-30 hover:opacity-60')}
              aria-label={`${n}`}
            >
              🔥
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4">
        <p className="micro-label mb-2 text-faint">NOTE (OPTIONAL)</p>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="A thought, a favorite line…"
          className="w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] text-ink placeholder:text-faint outline-none focus:border-accent-ink focus:ring-2 focus:ring-accent-soft"
        />
      </div>

      {pagesRead != null && pagesRead <= 0 ? (
        <p className="mt-3 text-sm font-medium text-warn">End page should be higher than start page.</p>
      ) : null}
      {error ? <p className="mt-3 text-sm font-medium text-down">{error}</p> : null}

      <Button fullWidth loading={saving} disabled={!canSubmit} onClick={submit} className="mt-5">
        {pagesRead && pagesRead > 0 ? `Log ${pagesRead} pages` : 'Log session'}
      </Button>
    </div>
  );
}
