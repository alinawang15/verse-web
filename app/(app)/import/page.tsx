'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import {
  parseGoodreadsCSV,
  matchAndImportBooks,
  type GoodreadsBook,
  type ImportSummary,
} from '@/lib/goodreads-import';
import { Button } from '@/components/ui/Button';

export default function ImportPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [books, setBooks] = useState<GoodreadsBook[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const onFile = async (file: File) => {
    setParseError(null);
    setSummary(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseGoodreadsCSV(text);
      if (parsed.length === 0) {
        setParseError('No books found — is this a Goodreads library export CSV?');
        setBooks(null);
        return;
      }
      setBooks(parsed);
    } catch {
      setParseError('Could not read that file.');
      setBooks(null);
    }
  };

  const runImport = async () => {
    if (!user || !books) return;
    setImporting(true);
    setProgress({ done: 0, total: books.length });
    const result = await matchAndImportBooks(books, user.id, (done, total) => setProgress({ done, total }));
    setSummary(result);
    setImporting(false);
    qc.invalidateQueries();
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/profile" className="text-sm font-bold text-muted hover:text-ink">
        ← Back
      </Link>
      <h1 className="mt-4 text-3xl font-black tracking-tight text-ink">Import from Goodreads</h1>
      <p className="mt-1 text-muted">
        Bring your whole library over — finished books, current reads, and your want-to-read shelf.
      </p>

      {/* How-to */}
      <div className="mt-5 rounded-[14px] border border-line bg-surface p-4 text-sm text-muted">
        <p className="font-bold text-ink">How to export your data</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>On Goodreads (desktop), go to <span className="font-semibold text-ink">My Books → Import and export</span>.</li>
          <li>Click <span className="font-semibold text-ink">Export Library</span> and wait for the CSV.</li>
          <li>Download it, then upload it below.</li>
        </ol>
      </div>

      {/* Upload */}
      {!summary ? (
        <div className="mt-5">
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
            }}
          />
          <button
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-line bg-surface p-8 text-center transition hover:border-faint"
          >
            <span className="text-2xl">📚</span>
            <span className="mt-2 text-sm font-extrabold text-ink">
              {fileName || 'Choose your Goodreads CSV'}
            </span>
            <span className="mt-0.5 text-xs text-faint">goodreads_library_export.csv</span>
          </button>

          {parseError ? <p className="mt-3 text-sm font-medium text-down">{parseError}</p> : null}

          {books ? (
            <div className="mt-5">
              <p className="text-sm text-muted">
                Found <span className="font-bold text-ink">{books.length}</span> books ready to import.
              </p>
              {importing ? (
                <div className="mt-4">
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent-ink transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-2 text-center text-sm text-muted">
                    Importing {progress.done} / {progress.total}…
                  </p>
                </div>
              ) : (
                <Button fullWidth onClick={runImport} className="mt-4">
                  Import {books.length} books
                </Button>
              )}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mt-5">
          <div className="rounded-[14px] border border-line bg-surface p-5">
            <p className="text-lg font-extrabold text-ink">Import complete 🎉</p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <SummaryStat label="MATCHED" value={summary.matched} />
              <SummaryStat label="ADDED" value={summary.created} />
              <SummaryStat label="SESSIONS" value={summary.sessionsCreated} />
              <SummaryStat label="READ" value={summary.byShelf.read} />
              <SummaryStat label="READING" value={summary.byShelf.currentlyReading} />
              <SummaryStat label="TO READ" value={summary.byShelf.toRead} />
            </div>
            {summary.skippedDuplicates > 0 ? (
              <p className="mt-3 text-sm text-muted">{summary.skippedDuplicates} already in your library — skipped.</p>
            ) : null}
            {summary.failed > 0 ? (
              <p className="mt-1 text-sm text-warn">{summary.failed} couldn&rsquo;t be matched.</p>
            ) : null}
          </div>
          <div className="mt-4 flex gap-3">
            <Link href="/stats" className="flex-1 rounded-full bg-accent px-5 py-3 text-center text-sm font-extrabold text-accent-fg transition hover:brightness-105">
              See your stats
            </Link>
            <Link href="/profile" className="rounded-full border border-line px-5 py-3 text-sm font-bold text-ink transition hover:bg-surface-2">
              Profile
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface-2 p-3 text-center">
      <div className="tabular text-xl text-ink">{value}</div>
      <div className="micro-label mt-1 text-faint">{label}</div>
    </div>
  );
}
