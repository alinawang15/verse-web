'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import {
  searchOpenLibrary,
  getReadingBooks,
  addToLibrary,
  coverUrl,
  type OpenLibraryResult,
} from '@/lib/books';
import { logSession, type SessionFormat } from '@/lib/sessions';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Cover } from '@/components/Cover';

type Selected = {
  bookId?: string;
  title: string;
  author: string;
  coverUrl: string | null;
  totalPages: number | null;
  olResult?: OpenLibraryResult;
};

const FORMATS: SessionFormat[] = ['paperback', 'hardcover', 'kindle', 'audiobook', 'pdf'];

export default function LogPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();

  const [selected, setSelected] = useState<Selected | null>(null);

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight text-ink">Log a session</h1>
      <p className="mt-1 text-muted">Track what you read and keep your streak alive.</p>

      {!selected ? (
        <BookPicker userId={user?.id} onPick={setSelected} />
      ) : (
        <SessionForm
          selected={selected}
          userId={user!.id}
          onBack={() => setSelected(null)}
          onLogged={() => {
            qc.invalidateQueries({ queryKey: ['feed'] });
            router.push('/feed');
          }}
        />
      )}
    </div>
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
    queryFn: () => getReadingBooks(userId!),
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
      <TextField
        placeholder="Search by title or author…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoFocus
      />

      {debounced.length < 3 && reading.data && reading.data.length > 0 ? (
        <div className="mt-6">
          <p className="micro-label mb-3 text-faint">CURRENTLY READING</p>
          <div className="space-y-2">
            {reading.data.map((entry) => (
              <BookRow
                key={entry.book_id}
                title={entry.book.title}
                author={entry.book.author}
                coverUrl={entry.book.cover_url}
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
                coverUrl={coverUrl(r.coverId, 'S')}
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
  coverUrl,
  onClick,
}: {
  title: string;
  author: string;
  coverUrl: string | null;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-2.5 text-left transition hover:border-faint"
    >
      <div className="w-9 shrink-0">
        <Cover url={coverUrl} title={title} />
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

  const pagesRead = useMemo(() => {
    const s = parseInt(startPage, 10);
    const e = parseInt(endPage, 10);
    return Number.isFinite(s) && Number.isFinite(e) ? e - s : null;
  }, [startPage, endPage]);

  const mins = parseInt(minutes, 10);
  const canSubmit =
    Number.isFinite(mins) && mins > 0 && pagesRead != null && pagesRead > 0 && !saving;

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
      userId,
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
        <TextField
          label="START PAGE"
          type="number"
          inputMode="numeric"
          placeholder="0"
          value={startPage}
          onChange={(e) => setStartPage(e.target.value)}
        />
        <TextField
          label="END PAGE"
          type="number"
          inputMode="numeric"
          placeholder={selected.totalPages ? String(selected.totalPages) : '—'}
          value={endPage}
          onChange={(e) => setEndPage(e.target.value)}
        />
      </div>

      <div className="mt-3">
        <TextField
          label="MINUTES READ"
          type="number"
          inputMode="numeric"
          placeholder="30"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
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
                (format === f
                  ? 'border-accent-ink bg-accent-soft text-ink'
                  : 'border-line bg-surface text-muted hover:text-ink')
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
              className={'text-2xl transition ' + (n <= rating ? 'text-accent-ink' : 'text-faint hover:text-muted')}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
            >
              ★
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
