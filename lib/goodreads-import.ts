import Papa from 'papaparse';
import { supabase } from './supabase';
import { enrichBookAsync } from './word-count-engine';

// ========================================================================
// Types
// ========================================================================

export type GoodreadsShelf = 'read' | 'currently-reading' | 'to-read';

export type GoodreadsBook = {
  title: string;
  author: string;
  isbn: string | null;
  isbn13: string | null;
  numberOfPages: number | null;
  dateRead: Date | null;
  dateAdded: Date | null;
  myRating: number | null;
  myReview: string | null;
  shelf: GoodreadsShelf;
  averageRating: number | null;
  publisher: string | null;
  yearPublished: number | null;
};

export type ImportSummary = {
  parsed: number;
  matched: number;
  created: number;
  skippedDuplicates: number;
  failed: number;
  byShelf: { read: number; currentlyReading: number; toRead: number };
  sessionsCreated: number;
  errors: Array<{ title: string; reason: string }>;
};

// ========================================================================
// Parser
// ========================================================================

/**
 * Parse a Goodreads CSV export.
 *
 * Goodreads exports have quirks:
 * - A BOM at the start of the file
 * - ISBN fields wrapped like `="0060590297"` to force-quote in Excel
 * - Reviews containing HTML (<br/>, <i>, etc.)
 * - Dates in YYYY/MM/DD format, sometimes blank
 * - Shelves as comma-separated list in the "Bookshelves" column;
 *   "Exclusive Shelf" is the single primary shelf (read/currently-reading/to-read)
 */
export function parseGoodreadsCSV(csvContent: string): GoodreadsBook[] {
  // Strip BOM if present.
  const stripped = csvContent.charCodeAt(0) === 0xfeff ? csvContent.slice(1) : csvContent;

  const result = Papa.parse<Record<string, string>>(stripped, {
    header: true,
    skipEmptyLines: true,
  });

  if (result.errors.length) {
    // Papa is lenient — most "errors" are just oddly quoted cells; ignore and
    // continue. Severe failures would throw above.
    console.warn('[goodreads-import] parse warnings:', result.errors.slice(0, 3));
  }

  return result.data
    .map(mapRow)
    .filter((b): b is GoodreadsBook => b != null && b.title.length > 0);
}

function mapRow(row: Record<string, string>): GoodreadsBook | null {
  const title = (row['Title'] ?? '').trim();
  if (!title) return null;

  const exclusiveShelf = (row['Exclusive Shelf'] ?? 'read').trim().toLowerCase();
  const shelf: GoodreadsShelf =
    exclusiveShelf === 'currently-reading'
      ? 'currently-reading'
      : exclusiveShelf === 'to-read'
        ? 'to-read'
        : 'read';

  return {
    title,
    author: (row['Author'] ?? '').trim(),
    isbn: cleanIsbn(row['ISBN']),
    isbn13: cleanIsbn(row['ISBN13']),
    numberOfPages: parsePositiveInt(row['Number of Pages']),
    dateRead: parseGoodreadsDate(row['Date Read']),
    dateAdded: parseGoodreadsDate(row['Date Added']),
    myRating: parseRating(row['My Rating']),
    myReview: stripHtml(row['My Review'] ?? '') || null,
    shelf,
    averageRating: parseFloatSafe(row['Average Rating']),
    publisher: (row['Publisher'] ?? '').trim() || null,
    yearPublished: parsePositiveInt(row['Year Published']),
  };
}

/** Goodreads wraps ISBNs like `="0060590297"` to force-quote in spreadsheets. */
function cleanIsbn(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^="|"$|^=|"/g, '').trim();
  if (!cleaned) return null;
  // Some exports use a literal "=" for books with no ISBN.
  if (!/^[0-9Xx]+$/.test(cleaned)) return null;
  return cleaned;
}

function parseGoodreadsDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Goodreads uses YYYY/MM/DD; also accept ISO just in case.
  const match = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseRating(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseInt(raw, 10);
  if (Number.isNaN(n) || n < 1 || n > 5) return null;
  return n;
}

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseInt(raw, 10);
  return Number.isNaN(n) || n <= 0 ? null : n;
}

function parseFloatSafe(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseFloat(raw);
  return Number.isNaN(n) ? null : n;
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ========================================================================
// Import engine
// ========================================================================

type ShelfStatus = 'reading' | 'finished' | 'want_to_read';

// Last-resort fallback for synthetic session timestamps when Goodreads has
// neither `Date Read` nor `Date Added`. Anchors the row in the recent past
// so the leaderboard 7-day window can still reflect imports if the user has
// no other recent activity.
function thirtyDaysAgo(): Date {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d;
}

function shelfToStatus(shelf: GoodreadsShelf): ShelfStatus {
  switch (shelf) {
    case 'currently-reading':
      return 'reading';
    case 'to-read':
      return 'want_to_read';
    case 'read':
    default:
      return 'finished';
  }
}

type BookRow = {
  id: string;
  title: string;
  author: string;
  total_pages: number | null;
  cover_url: string | null;
  isbn: string | null;
  open_library_key: string | null;
};

/**
 * Match a batch of Goodreads books to our `books` table, creating missing rows,
 * then create `user_books` and synthetic `reading_sessions` for the user.
 *
 * Matching strategy (first hit wins):
 *   1. ISBN13 exact match
 *   2. ISBN (10) exact match
 *   3. Title + author (case-insensitive)
 *
 * Synthetic sessions are only created for 'read' shelf entries with a dateRead,
 * and are flagged `is_imported = true` so pace/stats RPCs can exclude them.
 */
export async function matchAndImportBooks(
  books: GoodreadsBook[],
  userId: string,
  onProgress?: (done: number, total: number) => void
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    parsed: books.length,
    matched: 0,
    created: 0,
    skippedDuplicates: 0,
    failed: 0,
    byShelf: { read: 0, currentlyReading: 0, toRead: 0 },
    sessionsCreated: 0,
    errors: [],
  };

  if (!books.length) return summary;

  // Pre-fetch existing user_books so we can skip duplicates without a round-trip
  // per row.
  const { data: existingUB } = await supabase
    .from('user_books')
    .select('book_id')
    .eq('user_id', userId);
  const existingUserBooks = new Set((existingUB ?? []).map((r) => r.book_id as string));

  const BATCH = 25;
  for (let i = 0; i < books.length; i += BATCH) {
    const slice = books.slice(i, i + BATCH);
    await processBatch(slice, userId, existingUserBooks, summary);
    onProgress?.(Math.min(i + BATCH, books.length), books.length);
  }

  return summary;
}

async function processBatch(
  batch: GoodreadsBook[],
  userId: string,
  existingUserBooks: Set<string>,
  summary: ImportSummary
): Promise<void> {
  // Try to resolve each book concurrently (but queries are per-row because
  // PostgREST doesn't easily do OR-across-rows with good index use).
  const resolved = await Promise.all(
    batch.map(async (b) => ({ gb: b, book: await findOrCreateBook(b) }))
  );

  const importedAt = new Date().toISOString();
  const userBookRows: Array<{
    user_id: string;
    book_id: string;
    status: ShelfStatus;
    current_page: number;
    started_at: string | null;
    finished_at: string | null;
    imported_at: string;
    import_source: string;
  }> = [];
  const sessionRows: Array<{
    user_id: string;
    book_id: string;
    start_page: number;
    end_page: number;
    duration_minutes: number;
    format: null;
    note: string;
    rating: number | null;
    is_imported: true;
    created_at: string;
  }> = [];

  for (const { gb, book } of resolved) {
    if (!book) {
      summary.failed += 1;
      summary.errors.push({ title: gb.title, reason: 'Could not match or create book row' });
      continue;
    }
    summary.matched += 1;
    if (existingUserBooks.has(book.id)) {
      summary.skippedDuplicates += 1;
      continue;
    }
    existingUserBooks.add(book.id);

    const status = shelfToStatus(gb.shelf);
    if (gb.shelf === 'read') summary.byShelf.read += 1;
    else if (gb.shelf === 'currently-reading') summary.byShelf.currentlyReading += 1;
    else summary.byShelf.toRead += 1;

    const totalPages = book.total_pages ?? gb.numberOfPages ?? null;
    const finishedAt =
      status === 'finished' ? (gb.dateRead ?? gb.dateAdded ?? new Date()).toISOString() : null;
    const startedAt =
      status === 'reading'
        ? (gb.dateAdded ?? new Date()).toISOString()
        : status === 'finished'
          ? finishedAt
          : null;

    userBookRows.push({
      user_id: userId,
      book_id: book.id,
      status,
      current_page: status === 'finished' && totalPages ? totalPages : 0,
      started_at: startedAt,
      finished_at: finishedAt,
      imported_at: importedAt,
      import_source: 'goodreads_csv',
    });

    // Synthetic session for finished books so the heatmap, totals, and
    // leaderboard fallback (recent sessions in the last 7 days) reflect
    // imported history. Duration 0 so pace calcs stay clean even if the RPC
    // filter misses (belt + suspenders with `is_imported = true`).
    //
    // Date precedence: dateRead → dateAdded → 30 days ago. The fallback
    // ensures every finished book contributes *something* to the user's
    // historical totals even when the CSV row was missing both timestamps.
    if (status === 'finished' && totalPages && totalPages > 0) {
      const sessionDate = gb.dateRead ?? gb.dateAdded ?? thirtyDaysAgo();
      const reviewSuffix = gb.myReview ? `\n\n${gb.myReview}` : '';
      sessionRows.push({
        user_id: userId,
        book_id: book.id,
        start_page: 0,
        end_page: totalPages,
        duration_minutes: 0,
        format: null,
        note: `[Imported from Goodreads]${reviewSuffix}`,
        rating: gb.myRating,
        is_imported: true,
        created_at: sessionDate.toISOString(),
      });
    }
  }

  if (userBookRows.length) {
    const { error } = await supabase.from('user_books').insert(userBookRows);
    if (error) {
      summary.failed += userBookRows.length;
      summary.errors.push({ title: `(${userBookRows.length} rows)`, reason: error.message });
    } else {
      summary.created += userBookRows.length;
    }
  }

  if (sessionRows.length) {
    const { error } = await supabase.from('reading_sessions').insert(sessionRows);
    if (error) {
      summary.errors.push({ title: '(synthetic sessions)', reason: error.message });
    } else {
      summary.sessionsCreated += sessionRows.length;
    }
  }
}

async function findOrCreateBook(gb: GoodreadsBook): Promise<BookRow | null> {
  const match = await findExistingBook(gb);
  if (match) return match;

  const { data, error } = await supabase
    .from('books')
    .insert({
      title: gb.title,
      author: gb.author || 'Unknown author',
      total_pages: gb.numberOfPages,
      isbn: gb.isbn13 ?? gb.isbn ?? null,
      cover_url: null,
      open_library_key: null,
    })
    .select('id, title, author, total_pages, cover_url, isbn, open_library_key')
    .single();

  if (error) {
    // Unique-conflict race: another concurrent insert won. Re-fetch.
    if (error.code === '23505') {
      return findExistingBook(gb);
    }
    console.warn('[goodreads-import] insert book failed:', error.message);
    return null;
  }
  // Import-time enrichment is fire-and-forget: we don't want to block the
  // import on N Google Books round-trips. The nightly `enrich-book-word-counts`
  // task sweeps up anything this misses.
  if (data?.id) enrichBookAsync(data.id as string);
  return data as BookRow;
}

async function findExistingBook(gb: GoodreadsBook): Promise<BookRow | null> {
  const select = 'id, title, author, total_pages, cover_url, isbn, open_library_key';

  if (gb.isbn13) {
    const { data } = await supabase
      .from('books')
      .select(select)
      .eq('isbn', gb.isbn13)
      .maybeSingle();
    if (data) return data as BookRow;
  }
  if (gb.isbn) {
    const { data } = await supabase
      .from('books')
      .select(select)
      .eq('isbn', gb.isbn)
      .maybeSingle();
    if (data) return data as BookRow;
  }
  // Title + author (case-insensitive). `ilike` with exact string match,
  // escaping wildcards to avoid a user's title like "50%" going weird.
  const escapedTitle = gb.title.replace(/[%_]/g, '\\$&');
  const escapedAuthor = (gb.author || '').replace(/[%_]/g, '\\$&');
  const query = supabase.from('books').select(select).ilike('title', escapedTitle).limit(1);
  if (gb.author) query.ilike('author', escapedAuthor);
  const { data } = await query.maybeSingle();
  return (data as BookRow) ?? null;
}

// ========================================================================
// Cover enrichment (async, best-effort)
// ========================================================================

/**
 * Backfill cover_url and open_library_key for books that were just imported
 * without metadata. Designed to run in the background after matchAndImportBooks;
 * failures are non-fatal.
 */
export async function enrichCoversForUser(userId: string): Promise<{ updated: number }> {
  const { data } = await supabase
    .from('user_books')
    .select('book_id, book:books!inner(id, title, author, isbn, cover_url, open_library_key)')
    .eq('user_id', userId);

  const missing = ((data ?? []) as unknown as { book: BookRow | null }[])
    .map((r) => r.book)
    .filter((b): b is BookRow => !!b && !b.cover_url);

  let updated = 0;
  const BATCH = 10;
  for (let i = 0; i < missing.length; i += BATCH) {
    const slice = missing.slice(i, i + BATCH);
    const results = await Promise.all(slice.map((b) => resolveCover(b)));
    const patches = results.filter((r): r is NonNullable<typeof r> => r != null);
    for (const p of patches) {
      const { error } = await supabase
        .from('books')
        .update({ cover_url: p.cover_url, open_library_key: p.open_library_key })
        .eq('id', p.id);
      if (!error) updated += 1;
    }
    // Be polite to Open Library.
    if (i + BATCH < missing.length) await sleep(500);
  }
  return { updated };
}

async function resolveCover(
  book: BookRow
): Promise<{ id: string; cover_url: string; open_library_key: string | null } | null> {
  // Prefer direct ISBN cover (fast, one request).
  if (book.isbn) {
    const url = `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(
      book.isbn
    )}-M.jpg?default=false`;
    const ok = await headOk(url);
    if (ok) return { id: book.id, cover_url: url, open_library_key: book.open_library_key };
  }
  // Fall back to search by title+author.
  try {
    const q = `${book.title} ${book.author}`.trim();
    const fields = 'key,cover_i,isbn';
    const res = await fetch(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=1&fields=${fields}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const doc = json?.docs?.[0];
    if (!doc) return null;
    const coverId: number | undefined = doc.cover_i;
    if (!coverId) return null;
    return {
      id: book.id,
      cover_url: `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`,
      open_library_key: typeof doc.key === 'string' ? doc.key : null,
    };
  } catch {
    return null;
  }
}

async function headOk(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
