import { supabase } from './supabase';

// ========================================================================
// Types
// ========================================================================

export type WordCountSource =
  | 'api_google'
  | 'api_openlibrary'
  | 'calculated_from_pages'
  | 'user_provided'
  | 'community_average';

export type EstimationResult = {
  estimatedWordCount: number | null;
  standardizedPages: number | null;
  wordsPerPhysicalPage: number;
  source: WordCountSource;
};

export type BookForEstimation = {
  isbn13?: string | null;
  isbn?: string | null;
  title: string;
  author: string;
  totalPages: number | null;
  binding?: string | null;
};

// ========================================================================
// Constants
// ========================================================================

// The industry-standard trade-paperback word density. Used as the fallback
// everywhere the estimator has no better signal.
const FALLBACK_WORDS_PER_PAGE = 250;

const BINDING_WORDS_PER_PAGE: Record<string, number> = {
  'mass market paperback': 225,
  paperback: 250,
  'trade paperback': 275,
  hardcover: 300,
  hardback: 300,
  'kindle edition': 250,
  ebook: 250,
  'e-book': 250,
  'large print': 150,
};

// ========================================================================
// Public entry point
// ========================================================================

/**
 * Estimate a book's word count by cascading through Google Books →
 * Open Library → calculation-from-page-count. Always returns a result; the
 * final fallback is `total_pages * 250`, and if even that is missing, we
 * return a 250 wpp default so downstream stride math can still proceed.
 */
export async function estimateWordCount(
  book: BookForEstimation
): Promise<EstimationResult> {
  const isbn = book.isbn13 || book.isbn || null;

  if (isbn) {
    const google = await tryGoogleBooks(isbn, book);
    if (google) return google;

    const ol = await tryOpenLibrary(isbn);
    if (ol) return ol;
  }

  return fallbackFromPages(book);
}

// ========================================================================
// Method 1: Google Books
// ========================================================================

type GoogleVolume = {
  volumeInfo?: {
    pageCount?: number;
    printedPageCount?: number;
    printType?: string;
    categories?: string[];
    dimensions?: { height?: string; width?: string; thickness?: string };
    industryIdentifiers?: Array<{ type: string; identifier: string }>;
    title?: string;
  };
  saleInfo?: { isEbook?: boolean };
};

async function tryGoogleBooks(
  isbn: string,
  book: BookForEstimation
): Promise<EstimationResult | null> {
  try {
    const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(
      isbn
    )}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const item: GoogleVolume | undefined = json?.items?.[0];
    const info = item?.volumeInfo;
    if (!info) return null;

    const pageCount = info.printedPageCount ?? info.pageCount ?? book.totalPages ?? null;
    if (!pageCount || pageCount <= 0) return null;

    const wpp = wordsPerPageFromGoogle(info, book);
    const estimatedWordCount = Math.round(pageCount * wpp);
    return {
      estimatedWordCount,
      standardizedPages: Math.round(estimatedWordCount / 250),
      wordsPerPhysicalPage: wpp,
      source: 'api_google',
    };
  } catch (e) {
    console.warn('[word-count] google fetch failed:', (e as Error)?.message);
    return null;
  }
}

function wordsPerPageFromGoogle(
  info: NonNullable<GoogleVolume['volumeInfo']>,
  book: BookForEstimation
): number {
  // "Large print" flag in title/categories dominates any dimension-based guess.
  const haystack = `${info.title ?? ''} ${(info.categories ?? []).join(' ')} ${
    book.binding ?? ''
  }`.toLowerCase();
  if (haystack.includes('large print') || haystack.includes('large-print')) return 150;

  // Dimensions are strings like "20.00 cm". Parse conservatively.
  const heightCm = parseCm(info.dimensions?.height);
  const widthCm = parseCm(info.dimensions?.width);

  if (heightCm && widthCm) {
    if (widthCm > 15) return 150; // Oversized / large print form factor.
    if (heightCm >= 23) return 325; // Large hardcover.
    if (heightCm <= 17.5 && widthCm <= 11) return 225; // Mass market.
    if (heightCm <= 20.5 && widthCm <= 13.5) return 275; // Standard trade paperback.
    return 300; // Something bigger than trade, treat as hardcover.
  }

  // No dimensions — fall back to binding/printType.
  const printType = (info.printType ?? '').toLowerCase();
  const binding = (book.binding ?? '').toLowerCase();
  if (printType === 'book' && binding) {
    const hit = BINDING_WORDS_PER_PAGE[binding];
    if (hit) return hit;
  }
  // Google's printType is either 'BOOK' or 'MAGAZINE' — not granular enough to
  // distinguish bindings. Default to the trade-paperback baseline.
  return FALLBACK_WORDS_PER_PAGE;
}

function parseCm(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.match(/([\d.]+)\s*cm/i);
  if (!match) return null;
  const n = parseFloat(match[1]);
  return Number.isNaN(n) ? null : n;
}

// ========================================================================
// Method 2: Open Library
// ========================================================================

async function tryOpenLibrary(isbn: string): Promise<EstimationResult | null> {
  try {
    const url = `https://openlibrary.org/search.json?isbn=${encodeURIComponent(
      isbn
    )}&fields=number_of_pages_median&limit=1`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const pages: number | undefined = json?.docs?.[0]?.number_of_pages_median;
    if (!pages || pages <= 0) return null;

    const estimatedWordCount = pages * 250;
    return {
      estimatedWordCount,
      standardizedPages: Math.round(estimatedWordCount / 250),
      wordsPerPhysicalPage: 250,
      source: 'api_openlibrary',
    };
  } catch (e) {
    console.warn('[word-count] openlibrary fetch failed:', (e as Error)?.message);
    return null;
  }
}

// ========================================================================
// Method 3: Calculated fallback
// ========================================================================

function fallbackFromPages(book: BookForEstimation): EstimationResult {
  const binding = (book.binding ?? '').toLowerCase();
  const wpp = BINDING_WORDS_PER_PAGE[binding] ?? FALLBACK_WORDS_PER_PAGE;
  if (book.totalPages && book.totalPages > 0) {
    const estimatedWordCount = book.totalPages * wpp;
    return {
      estimatedWordCount,
      standardizedPages: Math.round(estimatedWordCount / 250),
      wordsPerPhysicalPage: wpp,
      source: 'calculated_from_pages',
    };
  }
  // No page count either — leave word count null so the UI can show "unknown"
  // while still keeping a safe conversion factor so stride math doesn't blow up.
  return {
    estimatedWordCount: null,
    standardizedPages: null,
    wordsPerPhysicalPage: FALLBACK_WORDS_PER_PAGE,
    source: 'calculated_from_pages',
  };
}

// ========================================================================
// DB integration
// ========================================================================

/**
 * Run the estimator against a single book row and persist the result.
 * Safe to call repeatedly — only overwrites when estimated_word_count is null
 * or when `force` is set.
 */
export async function enrichBook(bookId: string, force = false): Promise<boolean> {
  const { data: book } = await supabase
    .from('books')
    .select('id, title, author, total_pages, isbn, estimated_word_count')
    .eq('id', bookId)
    .maybeSingle();
  if (!book) return false;
  const row = book as {
    isbn: string | null;
    title: string;
    author: string;
    total_pages: number | null;
    estimated_word_count: number | null;
  };
  if (!force && row.estimated_word_count != null) return true;

  const result = await estimateWordCount({
    isbn: row.isbn,
    title: row.title,
    author: row.author,
    totalPages: row.total_pages,
  });

  const { error } = await supabase
    .from('books')
    .update({
      estimated_word_count: result.estimatedWordCount,
      standardized_pages: result.standardizedPages,
      words_per_physical_page: result.wordsPerPhysicalPage,
      word_count_source: result.source,
    })
    .eq('id', bookId);

  if (error) {
    console.warn('[word-count] enrichBook update failed:', error.message);
    return false;
  }
  return true;
}

/** Fire-and-forget enrichment for a newly-inserted book. */
export function enrichBookAsync(bookId: string): void {
  void enrichBook(bookId).catch((e) => {
    console.warn('[word-count] async enrich failed:', e?.message);
  });
}
