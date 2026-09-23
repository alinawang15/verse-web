// Supabase Edge Function: generate-reflection-question
//
// Generates a single, spoiler-safe reflection question for a (book, progress
// bucket) pair via Claude. Caches the result in `reflection_questions` so the
// next reader at the same milestone can be served instantly without paying
// the API cost twice.
//
// Auth: requires a signed-in user's JWT (supabase.functions.invoke sends it).
// The user is taken from that token, never from the body, and each user is
// rate limited because a cache miss costs a Claude call.
//
// Body:
//   { book_id: uuid, progress_percentage: number }
//   (a legacy `user_id` field from older clients is ignored)
//
// Returns:
//   { question: { id, book_id, progress_bucket, question_text, source } }
//
// Strategy:
//   1. Compute the progress bucket from the percentage.
//   2. Try `next_reflection_question` — if there's an unseen book-specific
//      or fallback question, return it directly (no AI call).
//   3. Otherwise, call Claude with the book's title/author + Open Library
//      subjects (best-effort, no spoilers). Cache the question.
//
// Required env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY
// Optional env: ANTHROPIC_MODEL (defaults to DEFAULT_ANTHROPIC_MODEL),
//               REFLECTION_RATE_LIMIT_PER_HOUR (defaults to 20)

// @ts-expect-error — Deno-only import, resolved at deploy time.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// @ts-expect-error — Deno global.
declare const Deno: {
  env: { get(k: string): string | undefined };
  serve(h: (r: Request) => Promise<Response>): void;
};

type Bucket = '0-15' | '15-40' | '40-70' | '70-90' | '90-100';

type Question = {
  id: string;
  book_id: string | null;
  progress_bucket: Bucket;
  question_text: string;
  source: 'fallback' | 'ai';
};

const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5';
const ANTHROPIC_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_SECONDS = 60 * 60;
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

// @ts-expect-error — Deno global.
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return json({ error: 'POST only' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!supabaseUrl || !serviceKey) {
    return json({ error: 'Missing SUPABASE_URL / SERVICE_ROLE_KEY' }, 500);
  }
  if (!anthropicKey) {
    return json({ error: 'Missing ANTHROPIC_API_KEY' }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // Identify the caller from their JWT. The anon key is also a valid JWT, so
  // verify_jwt alone would let signed-out callers through; getUser rejects it.
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  const { data: auth } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
  const userId = auth.user?.id;
  if (!userId) {
    return json({ error: 'Sign in required' }, 401);
  }

  let payload: { book_id?: string; progress_percentage?: number };
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const bookId = payload.book_id;
  const pct = Number(payload.progress_percentage);
  if (!bookId || !Number.isFinite(pct)) {
    return json({ error: 'book_id and progress_percentage are required' }, 400);
  }

  const bucket = bucketFor(pct);

  // 1. Try the cache: book-specific or fallback question the user hasn't seen.
  const { data, error } = await supabase.rpc('next_reflection_question', {
    p_user_id: userId,
    p_book_id: bookId,
    p_bucket: bucket,
  });
  if (!error) {
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      return json({ question: row as Question });
    }
  } else {
    console.warn('next_reflection_question rpc failed:', error.message);
  }

  // 2. Cache miss — generate via Claude, which costs money, so rate limit it.
  const limit = Number(Deno.env.get('REFLECTION_RATE_LIMIT_PER_HOUR') ?? 20);
  const { data: allowed, error: limitErr } = await supabase.rpc('consume_rate_limit', {
    p_user_id: userId,
    p_bucket: 'generate-reflection-question',
    p_limit: limit,
    p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
  });
  if (limitErr) {
    // Fail closed: an unmetered path to the Claude API is the thing to avoid.
    console.warn('consume_rate_limit failed:', limitErr.message);
    return json({ error: 'Try again later' }, 503);
  }
  if (!allowed) {
    return json({ error: 'Too many requests' }, 429);
  }

  const { data: book, error: bookErr } = await supabase
    .from('books')
    .select('id, title, author, open_library_key')
    .eq('id', bookId)
    .maybeSingle();

  if (bookErr || !book) {
    return json({ error: 'Book not found' }, 404);
  }

  const subjects = await fetchOpenLibrarySubjects(book.open_library_key as string | null);
  const questionText = await generateQuestion({
    title: book.title as string,
    author: book.author as string,
    subjects,
    bucket,
    apiKey: anthropicKey,
    model: Deno.env.get('ANTHROPIC_MODEL') || DEFAULT_ANTHROPIC_MODEL,
  });

  if (!questionText) {
    // Final fallback: just return any seeded question for this bucket.
    const { data: seeded } = await supabase
      .from('reflection_questions')
      .select('id, book_id, progress_bucket, question_text, source')
      .is('book_id', null)
      .eq('progress_bucket', bucket)
      .limit(1)
      .maybeSingle();
    if (seeded) return json({ question: seeded as Question });
    return json({ error: 'Could not generate or find a question' }, 500);
  }

  // 3. Cache it under this book + bucket so future readers hit the cache.
  const { data: inserted, error: insertErr } = await supabase
    .from('reflection_questions')
    .insert({
      book_id: bookId,
      progress_bucket: bucket,
      question_text: questionText,
      source: 'ai',
    })
    .select('id, book_id, progress_bucket, question_text, source')
    .single();

  if (insertErr || !inserted) {
    console.warn('reflection_questions insert failed:', insertErr?.message);
    // Still return the question text — caller can use it transiently.
    return json({
      question: {
        id: '',
        book_id: bookId,
        progress_bucket: bucket,
        question_text: questionText,
        source: 'ai',
      } satisfies Question,
    });
  }

  return json({ question: inserted as Question });
});

// ============================================================================
// Helpers
// ============================================================================

function bucketFor(pct: number): Bucket {
  if (pct < 15) return '0-15';
  if (pct < 40) return '15-40';
  if (pct < 70) return '40-70';
  if (pct < 90) return '70-90';
  return '90-100';
}

async function fetchOpenLibrarySubjects(key: string | null): Promise<string[]> {
  if (!key) return [];
  try {
    const res = await fetch(`https://openlibrary.org${key}.json`, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const subjects = Array.isArray(data?.subjects) ? data.subjects : [];
    return (subjects as string[]).slice(0, 10);
  } catch (e) {
    console.warn('open library subjects fetch failed:', (e as Error).message);
    return [];
  }
}

async function generateQuestion(args: {
  title: string;
  author: string;
  subjects: string[];
  bucket: Bucket;
  apiKey: string;
  model: string;
}): Promise<string | null> {
  const { title, author, subjects, bucket, apiKey, model } = args;
  const subjectLine = subjects.length > 0 ? `Themes/subjects: ${subjects.join(', ')}.` : '';

  const stage = STAGE_GUIDANCE[bucket];

  const systemPrompt = `You write thoughtful, single-sentence reflection prompts for readers who are mid-book. Strict rules:
- The reader is at the "${bucket}" progress mark. Tailor the question to that stage: ${stage}
- NEVER reveal plot points, character fates, or twists.
- NEVER assume specific events have happened — phrase questions around the reader's experience, themes, or curiosity, not story specifics.
- Question must be a single sentence, 8 to 200 characters, ending with a question mark.
- No preamble, no quotes, no markdown — just the question text.
- Use a warm, curious, second-person voice ("you", "your").`;

  const userPrompt = `Book: "${title}" by ${author}.
${subjectLine}
Reader progress: ${bucket}.

Write one reflection question.`;

  try {
    const res = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: 200,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
      signal: AbortSignal.timeout(ANTHROPIC_TIMEOUT_MS),
    });
    if (!res.ok) {
      const body = await res.text();
      console.warn('anthropic call failed:', res.status, body.slice(0, 500));
      return null;
    }
    const data = await res.json();
    const text =
      Array.isArray(data?.content) && data.content[0]?.type === 'text'
        ? String(data.content[0].text ?? '')
        : '';
    const cleaned = sanitizeQuestion(text);
    return cleaned;
  } catch (e) {
    console.warn('anthropic call error:', (e as Error).message);
    return null;
  }
}

const STAGE_GUIDANCE: Record<Bucket, string> = {
  '0-15': 'first impressions, anticipation, what drew them in.',
  '15-40': "early engagement — atmosphere, voice, what's sticking.",
  '40-70': 'middle-stretch reflection — themes, emerging ideas, characters.',
  '70-90': 'building resonance as the book heads toward its end.',
  '90-100': "lasting impressions, takeaways, what they'll remember.",
};

function sanitizeQuestion(raw: string): string | null {
  let text = raw.trim();
  // Strip wrapping quotes / asterisks if Claude added them.
  text = text.replace(/^["'`*_\s]+|["'`*_\s]+$/g, '');
  // Collapse whitespace.
  text = text.replace(/\s+/g, ' ');
  // Take the first sentence if the model produced more than one.
  const firstQ = text.indexOf('?');
  if (firstQ !== -1) text = text.slice(0, firstQ + 1);
  if (text.length < 8 || text.length > 240) return null;
  if (!text.endsWith('?')) return null;
  return text;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
