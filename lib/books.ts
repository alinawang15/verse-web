import { supabase } from './supabase';
import { enrichBookAsync } from './word-count-engine';

export type OpenLibraryResult = {
  openLibraryKey: string;
  title: string;
  author: string;
  coverId: number | null;
  totalPages: number | null;
};

export type Book = {
  id: string;
  title: string;
  author: string;
  total_pages: number | null;
  cover_url: string | null;
  isbn: string | null;
  open_library_key: string | null;
  estimated_word_count?: number | null;
};

export type UserBookStatus = 'reading' | 'finished' | 'want_to_read' | 'abandoned';

export type UserBook = {
  user_id: string;
  book_id: string;
  status: UserBookStatus;
  current_page: number;
  started_at: string | null;
  finished_at: string | null;
  total_time_minutes: number;
  average_pace: number | null;
  /** Set when this row was created via Goodreads CSV import. Only populated
   *  by callers that explicitly select these columns (currently `getUserBook`). */
  imported_at?: string | null;
  import_source?: string | null;
};

export type LibraryEntry = UserBook & { book: Book };

export function coverUrl(coverId: number | null, size: 'S' | 'M' | 'L' = 'M'): string | null {
  return coverId ? `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg` : null;
}

// ---------- Open Library search ----------

export async function searchOpenLibrary(
  query: string,
  limit = 20,
  signal?: AbortSignal
): Promise<OpenLibraryResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // Request only the fields we need — default response includes ~50 fields per doc
  // and can be 500KB+ for a single query, which dominates perceived latency.
  const fields = 'key,title,author_name,cover_i,number_of_pages_median';
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
    trimmed
  )}&limit=${limit}&fields=${fields}`;
  const res = await fetch(url, { signal });
  // Open Library returns 422 for extremely short / ambiguous queries.
  // Treat that as "not enough to search yet" rather than an error surface.
  if (res.status === 422) return [];
  if (!res.ok) throw new Error(`Open Library search failed: ${res.status}`);
  const data = await res.json();

  type Doc = {
    key: string;
    title: string;
    author_name?: string[];
    cover_i?: number;
    number_of_pages_median?: number;
  };

  return (data.docs as Doc[])
    .filter((d) => d.title && d.key)
    .map((d) => ({
      openLibraryKey: d.key,
      title: d.title,
      author: d.author_name?.[0] ?? 'Unknown author',
      coverId: d.cover_i ?? null,
      totalPages: d.number_of_pages_median ?? null,
    }));
}

// ---------- Book catalog upsert ----------

async function upsertOpenLibraryBook(result: OpenLibraryResult): Promise<Book | null> {
  const { data: existing } = await supabase
    .from('books')
    .select('id, title, author, total_pages, cover_url, isbn, open_library_key')
    .eq('open_library_key', result.openLibraryKey)
    .maybeSingle();

  if (existing) return existing as Book;

  const { data, error } = await supabase
    .from('books')
    .insert({
      title: result.title,
      author: result.author,
      total_pages: result.totalPages,
      cover_url: coverUrl(result.coverId),
      open_library_key: result.openLibraryKey,
    })
    .select('id, title, author, total_pages, cover_url, isbn, open_library_key')
    .single();

  if (error) {
    // Race: another client inserted the same key between select and insert. Re-read.
    if (error.code === '23505') {
      const { data: raced } = await supabase
        .from('books')
        .select('id, title, author, total_pages, cover_url, isbn, open_library_key')
        .eq('open_library_key', result.openLibraryKey)
        .maybeSingle();
      return (raced as Book) ?? null;
    }
    console.warn('upsertOpenLibraryBook failed:', error.message);
    return null;
  }
  if (data?.id) enrichBookAsync(data.id);
  return data as Book;
}

export async function createManualBook(input: {
  title: string;
  author: string;
  totalPages: number | null;
}): Promise<Book | null> {
  const { data, error } = await supabase
    .from('books')
    .insert({
      title: input.title.trim(),
      author: input.author.trim(),
      total_pages: input.totalPages,
    })
    .select('id, title, author, total_pages, cover_url, isbn, open_library_key')
    .single();

  if (error) {
    console.warn('createManualBook failed:', error.message);
    return null;
  }
  if (data?.id) enrichBookAsync(data.id);
  return data as Book;
}

// ---------- user_books shelf management ----------

export async function addToLibrary(args: {
  userId: string;
  book: Book | OpenLibraryResult;
  status?: UserBookStatus;
}): Promise<{ book: Book; userBook: UserBook } | null> {
  const status = args.status ?? 'want_to_read';

  let book: Book | null;
  if ('id' in args.book) {
    book = args.book;
  } else {
    book = await upsertOpenLibraryBook(args.book);
  }
  if (!book) return null;

  const { data: existing } = await supabase
    .from('user_books')
    .select('user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace')
    .eq('user_id', args.userId)
    .eq('book_id', book.id)
    .maybeSingle();

  if (existing) return { book, userBook: existing as UserBook };

  const startedAt = status === 'reading' ? new Date().toISOString() : null;
  const finishedAt = status === 'finished' ? new Date().toISOString() : null;

  const { data, error } = await supabase
    .from('user_books')
    .insert({
      user_id: args.userId,
      book_id: book.id,
      status,
      current_page: 0,
      started_at: startedAt,
      finished_at: finishedAt,
    })
    .select('user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace')
    .single();

  if (error) {
    console.warn('addToLibrary failed:', error.message);
    return null;
  }
  return { book, userBook: data as UserBook };
}

export async function updateBookStatus(args: {
  userId: string;
  bookId: string;
  status: UserBookStatus;
}): Promise<UserBook | null> {
  const patch: Partial<UserBook> = { status: args.status };
  const now = new Date().toISOString();
  if (args.status === 'reading') patch.started_at = now;
  if (args.status === 'finished') patch.finished_at = now;

  const { data, error } = await supabase
    .from('user_books')
    .update(patch)
    .eq('user_id', args.userId)
    .eq('book_id', args.bookId)
    .select('user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace')
    .single();

  if (error) {
    console.warn('updateBookStatus failed:', error.message);
    return null;
  }
  return data as UserBook;
}

export async function getReadingBooks(userId: string): Promise<LibraryEntry[]> {
  const { data, error } = await supabase
    .from('user_books')
    .select(`
      user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace,
      book:books (id, title, author, total_pages, cover_url, isbn, open_library_key)
    `)
    .eq('user_id', userId)
    .eq('status', 'reading');

  if (error) {
    console.warn('getReadingBooks failed:', error.message);
    return [];
  }
  return (data as any[]).map((row) => ({ ...row, book: row.book as Book })) as LibraryEntry[];
}

// Books you can log a session against: what you're reading plus your to-read
// shelf (logging a want-to-read book starts it). Reading books come first.
export async function getLoggableBooks(userId: string): Promise<LibraryEntry[]> {
  const { data, error } = await supabase
    .from('user_books')
    .select(`
      user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace,
      book:books (id, title, author, total_pages, cover_url, isbn, open_library_key)
    `)
    .eq('user_id', userId)
    .in('status', ['reading', 'want_to_read'])
    .order('status', { ascending: true }); // 'reading' sorts before 'want_to_read'

  if (error) {
    console.warn('getLoggableBooks failed:', error.message);
    return [];
  }
  return (data as any[]).map((row) => ({ ...row, book: row.book as Book })) as LibraryEntry[];
}

// Fallback pace used before the user has 3+ sessions. Kept in sync with the
// SQL default in `get_user_reading_pace` so the first-session UX is consistent
// whether the RPC responds or not.
export const DEFAULT_READING_PACE = 0.75;

export type ReadingPace = {
  pace: number;                // pages per minute (alias of rawPagesPerMinute)
  rawPagesPerMinute: number;   // physical pages per minute — used for smart pre-fill
  versesPerMinute: number;     // standardized (verses) per minute — used for display / comparison
  sessionCount: number;        // qualifying sessions behind the average
};

/**
 * Pages-per-minute and verses-per-minute over the user's recent sessions
 * (server-computed). Falls back to `DEFAULT_READING_PACE` with
 * `sessionCount: 0` on any error or if the RPC isn't deployed yet, so the
 * completion sheet never blocks on it.
 *
 * The `pace` alias is kept for the existing smart end-page pre-fill callers
 * that predate verses.
 */
export async function getUserReadingPace(userId: string): Promise<ReadingPace> {
  const { data, error } = await supabase.rpc('get_user_reading_pace', {
    p_user_id: userId,
  });
  if (error) {
    console.warn('get_user_reading_pace failed:', error.message);
    return {
      pace: DEFAULT_READING_PACE,
      rawPagesPerMinute: DEFAULT_READING_PACE,
      versesPerMinute: DEFAULT_READING_PACE,
      sessionCount: 0,
    };
  }
  const row = Array.isArray(data) ? data[0] : data;
  const rawPages = Number(row?.raw_pages_per_minute ?? row?.pace);
  const verses = Number(row?.verses_per_minute);
  const sessionCount = Number(row?.session_count);
  const safePages =
    Number.isFinite(rawPages) && rawPages > 0 ? rawPages : DEFAULT_READING_PACE;
  const safeVerses =
    Number.isFinite(verses) && verses > 0 ? verses : safePages;
  return {
    pace: safePages,
    rawPagesPerMinute: safePages,
    versesPerMinute: safeVerses,
    sessionCount: Number.isFinite(sessionCount) ? sessionCount : 0,
  };
}

export async function updateCurrentPage(args: {
  userId: string;
  bookId: string;
  currentPage: number;
}): Promise<UserBook | null> {
  const { data, error } = await supabase
    .from('user_books')
    .update({ current_page: args.currentPage })
    .eq('user_id', args.userId)
    .eq('book_id', args.bookId)
    .select('user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace')
    .single();
  if (error) {
    console.warn('updateCurrentPage failed:', error.message);
    return null;
  }
  return data as UserBook;
}

export async function getLibrary(userId: string): Promise<LibraryEntry[]> {
  const { data, error } = await supabase
    .from('user_books')
    .select(`
      user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace,
      book:books (id, title, author, total_pages, cover_url, isbn, open_library_key)
    `)
    .eq('user_id', userId);

  if (error) {
    console.warn('getLibrary failed:', error.message);
    return [];
  }
  return (data as any[]).map((row) => ({ ...row, book: row.book as Book })) as LibraryEntry[];
}

/** Book ids the user has marked private. Returns an empty set if the privacy
 *  column has not been applied yet (supabase/privacy.sql), so callers never break. */
export async function getPrivateBookIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('user_books')
    .select('book_id')
    .eq('user_id', userId)
    .eq('is_private', true);
  if (error) {
    console.warn('getPrivateBookIds failed:', error.message);
    return new Set();
  }
  return new Set((data ?? []).map((r) => r.book_id as string));
}

/** Mark a book private or public for this user. Private hides its sessions and
 *  feed events from everyone else (enforced in RLS by supabase/privacy.sql). */
export async function setBookPrivacy(args: {
  userId: string;
  bookId: string;
  isPrivate: boolean;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await supabase
    .from('user_books')
    .update({ is_private: args.isPrivate })
    .eq('user_id', args.userId)
    .eq('book_id', args.bookId);
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}

export async function getBook(bookId: string): Promise<Book | null> {
  const { data, error } = await supabase
    .from('books')
    .select('id, title, author, total_pages, cover_url, isbn, open_library_key, estimated_word_count')
    .eq('id', bookId)
    .maybeSingle();
  if (error) {
    console.warn('getBook failed:', error.message);
    return null;
  }
  return data as Book | null;
}

export async function getUserBook(userId: string, bookId: string): Promise<UserBook | null> {
  const { data, error } = await supabase
    .from('user_books')
    .select(
      'user_id, book_id, status, current_page, started_at, finished_at, total_time_minutes, average_pace'
    )
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .maybeSingle();
  if (error) {
    console.warn('getUserBook failed:', error.message);
    return null;
  }
  return data as UserBook | null;
}

export async function getSessionsForBook(userId: string, bookId: string) {
  const { data, error } = await supabase
    .from('reading_sessions')
    .select(
      'id, start_page, end_page, pages_read, duration_minutes, pages_per_hour, verses, verses_per_hour, format, note, rating, is_estimated, is_imported, created_at'
    )
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('getSessionsForBook failed:', error.message);
    return [];
  }
  return data;
}

export type SessionFormat = 'paperback' | 'hardcover' | 'kindle' | 'audiobook' | 'pdf';

/**
 * Most recent non-null format for this user+book. Quick Log uses this so a
 * re-log of the same book inherits its previous format without asking.
 */
export async function getLastFormatForBook(
  userId: string,
  bookId: string
): Promise<SessionFormat | null> {
  const { data, error } = await supabase
    .from('reading_sessions')
    .select('format')
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .not('format', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn('getLastFormatForBook failed:', error.message);
    return null;
  }
  return (data?.format as SessionFormat | null) ?? null;
}

/**
 * Most common duration (minutes) across the user's last 10 sessions — used
 * by Quick Log to pre-select a pill. Returns null with no history so the
 * caller can fall back to its own default.
 */
export async function getMostCommonDurationMinutes(userId: string): Promise<number | null> {
  const { data, error } = await supabase
    .from('reading_sessions')
    .select('duration_minutes')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error || !data || data.length === 0) {
    if (error) console.warn('getMostCommonDurationMinutes failed:', error.message);
    return null;
  }
  const counts = new Map<number, number>();
  for (const row of data as Array<{ duration_minutes: number | null }>) {
    const d = row.duration_minutes;
    if (d == null || d <= 0) continue;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [d, c] of counts) {
    if (c > bestCount) {
      best = d;
      bestCount = c;
    }
  }
  return best;
}
