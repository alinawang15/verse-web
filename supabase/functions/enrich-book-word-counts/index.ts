// Supabase Edge Function: enrich-book-word-counts
//
// Sweeps books where `estimated_word_count IS NULL` and populates the word-
// count / standardized-pages fields using Google Books → Open Library →
// calculation fallback. Designed to be triggered nightly via cron, or invoked
// manually from an admin endpoint. Idempotent — books that already have a
// word count are skipped.
//
// Deploy: supabase functions deploy enrich-book-word-counts
// Schedule: supabase functions schedule enrich-book-word-counts --cron "0 5 * * *"
//
// Required env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Optional: BATCH_LIMIT (default 200), BATCH_SIZE (default 10), BATCH_DELAY_MS (default 1000)

// @ts-expect-error — Deno-only import, resolved at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// @ts-expect-error — Deno global.
declare const Deno: {
  env: { get(k: string): string | undefined };
  serve(h: (r: Request) => Promise<Response>): void;
};

type BookRow = {
  id: string;
  title: string;
  author: string;
  total_pages: number | null;
  isbn: string | null;
};

type GoogleVolumeInfo = {
  title?: string;
  categories?: string[];
  pageCount?: number;
  printedPageCount?: number;
  dimensions?: { height?: string; width?: string };
};

type WordCountSource =
  | 'api_google'
  | 'api_openlibrary'
  | 'calculated_from_pages';

type EstimationResult = {
  estimatedWordCount: number | null;
  standardizedPages: number | null;
  wordsPerPhysicalPage: number;
  source: WordCountSource;
};

const FALLBACK_WPP = 250;
// ========================================================================
// HTTP entry point
// ========================================================================

// @ts-expect-error — Deno global.
Deno.serve(async (req: Request): Promise<Response> => {
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) {
      return json({ error: 'Missing SUPABASE_URL / SERVICE_ROLE_KEY' }, 500);
    }

    const params = new URL(req.url).searchParams;
    const limit = clampInt(params.get('limit'), 200, 1, 1000);
    const batchSize = clampInt(params.get('batch'), 10, 1, 50);
    const batchDelayMs = clampInt(params.get('delay'), 1000, 0, 10000);

    const supabase = createClient(url, key);
    const { data, error } = await supabase
      .from('books')
      .select('id, title, author, total_pages, isbn')
      .is('estimated_word_count', null)
      .limit(limit);

    if (error) return json({ error: error.message }, 500);
    const books = (data ?? []) as BookRow[];

    let ok = 0;
    let failed = 0;
    const errors: Array<{ id: string; reason: string }> = [];

    for (let i = 0; i < books.length; i += batchSize) {
      const slice = books.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (b): Promise<{ id: string; ok: boolean; reason?: string }> => {
          try {
            const est = await estimate(b);
            const { error: upErr } = await supabase
              .from('books')
              .update({
                estimated_word_count: est.estimatedWordCount,
                standardized_pages: est.standardizedPages,
                words_per_physical_page: est.wordsPerPhysicalPage,
                word_count_source: est.source,
              })
              .eq('id', b.id);
            if (upErr) throw new Error(upErr.message);
            return { id: b.id, ok: true };
          } catch (e) {
            return { id: b.id, ok: false, reason: (e as Error).message };
          }
        })
      );
      for (const r of results) {
        if (r.ok) ok += 1;
        else {
          failed += 1;
          errors.push({ id: r.id, reason: r.reason ?? 'unknown' });
        }
      }
      if (i + batchSize < books.length && batchDelayMs > 0) {
        await sleep(batchDelayMs);
      }
    }

    // Re-run backfill so existing sessions pick up the newly-accurate
    // words_per_physical_page values. (The AFTER UPDATE trigger on books also
    // handles per-book recalc in real time; the explicit sweep catches any
    // legacy rows whose trigger fired before the current logic landed.)
    if (ok > 0) {
      await supabase.rpc('backfill_session_verses');
    }

    return json({
      scanned: books.length,
      updated: ok,
      failed,
      errors: errors.slice(0, 20),
    });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

// ========================================================================
// Estimation (mirror of lib/word-count-engine.ts, Deno-compatible)
// ========================================================================

async function estimate(book: BookRow): Promise<EstimationResult> {
  if (book.isbn) {
    const g = await tryGoogle(book);
    if (g) return g;
    const o = await tryOpenLibrary(book.isbn);
    if (o) return o;
  }
  return fallback(book);
}

async function tryGoogle(book: BookRow): Promise<EstimationResult | null> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(book.isbn!)}`
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { items?: { volumeInfo?: GoogleVolumeInfo }[] };
    const info = json?.items?.[0]?.volumeInfo;
    if (!info) return null;
    const pageCount = info.printedPageCount ?? info.pageCount ?? book.total_pages ?? null;
    if (!pageCount || pageCount <= 0) return null;
    const wpp = wppFromGoogle(info);
    const words = Math.round(pageCount * wpp);
    return {
      estimatedWordCount: words,
      standardizedPages: Math.round(words / 250),
      wordsPerPhysicalPage: wpp,
      source: 'api_google',
    };
  } catch {
    return null;
  }
}

function wppFromGoogle(info: GoogleVolumeInfo): number {
  const hay = `${info.title ?? ''} ${(info.categories ?? []).join(' ')}`.toLowerCase();
  if (hay.includes('large print') || hay.includes('large-print')) return 150;
  const h = parseCm(info?.dimensions?.height);
  const w = parseCm(info?.dimensions?.width);
  if (h && w) {
    if (w > 15) return 150;
    if (h >= 23) return 325;
    if (h <= 17.5 && w <= 11) return 225;
    if (h <= 20.5 && w <= 13.5) return 275;
    return 300;
  }
  return FALLBACK_WPP;
}

function parseCm(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.match(/([\d.]+)\s*cm/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isNaN(n) ? null : n;
}

async function tryOpenLibrary(isbn: string): Promise<EstimationResult | null> {
  try {
    const res = await fetch(
      `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&fields=number_of_pages_median&limit=1`
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { docs?: { number_of_pages_median?: number }[] };
    const pages = json?.docs?.[0]?.number_of_pages_median;
    if (!pages || pages <= 0) return null;
    const words = pages * 250;
    return {
      estimatedWordCount: words,
      standardizedPages: Math.round(words / 250),
      wordsPerPhysicalPage: 250,
      source: 'api_openlibrary',
    };
  } catch {
    return null;
  }
}

function fallback(book: BookRow): EstimationResult {
  const wpp = FALLBACK_WPP;
  if (book.total_pages && book.total_pages > 0) {
    const words = book.total_pages * wpp;
    return {
      estimatedWordCount: words,
      standardizedPages: Math.round(words / 250),
      wordsPerPhysicalPage: wpp,
      source: 'calculated_from_pages',
    };
  }
  return {
    estimatedWordCount: null,
    standardizedPages: null,
    wordsPerPhysicalPage: wpp,
    source: 'calculated_from_pages',
  };
}

// ========================================================================
// Helpers
// ========================================================================

function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = raw ? parseInt(raw, 10) : fallback;
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
