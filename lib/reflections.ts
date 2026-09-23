import { supabase } from './supabase';

// ============================================================================
// Types
// ============================================================================

export type ReflectionBucket = '0-15' | '15-40' | '40-70' | '70-90' | '90-100';

export type ReflectionQuestion = {
  id: string;
  book_id: string | null;
  progress_bucket: ReflectionBucket;
  question_text: string;
  source: 'fallback' | 'ai';
};

export type Reflection = {
  id: string;
  user_id: string;
  session_id: string;
  book_id: string;
  question_id: string | null;
  question_text: string;
  response_text: string;
  progress_percentage: number | null;
  created_at: string;
};

// ============================================================================
// Frequency / eligibility
// ============================================================================

export type ReflectionEligibilityInput = {
  userId: string;
  bookId: string;
  durationMinutes: number;
  /** True iff the session was estimated (Quick Log without observed end page). */
  isEstimated: boolean;
  /** Progress (0–100) AT the start of this session, before pages added. */
  prevProgressPercentage: number;
  /** Progress (0–100) AFTER the session. */
  newProgressPercentage: number;
  /** Whether this is the user's first logged session for this book. */
  isFirstSession: boolean;
};

/**
 * Decide whether the post-session reflection card should appear.
 * Mirrors the spec: first session for new book, 25% bucket-crossings, ≥10min,
 * never on estimates, once/day across all books, 2-week cooloff after 3 skips.
 */
export async function shouldShowReflection(
  input: ReflectionEligibilityInput
): Promise<{ ok: true; bucket: ReflectionBucket } | { ok: false; reason: string }> {
  if (input.isEstimated) return { ok: false, reason: 'estimated session' };
  if (input.durationMinutes < 10) return { ok: false, reason: 'session under 10 min' };

  // User-level cooloff (3 skips in a row triggers a 2-week pause).
  const { data: user } = await supabase
    .from('users')
    .select('reflection_skip_count, reflection_cooloff_until')
    .eq('id', input.userId)
    .maybeSingle();
  if (user?.reflection_cooloff_until) {
    const until = new Date(user.reflection_cooloff_until as string).getTime();
    if (Number.isFinite(until) && until > Date.now()) {
      return { ok: false, reason: 'cooloff active' };
    }
  }

  // Once per calendar day across all books.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count } = await supabase
    .from('reflections')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', input.userId)
    .gte('created_at', startOfDay.toISOString());
  if ((count ?? 0) > 0) return { ok: false, reason: 'already reflected today' };

  // Trigger conditions: first session for the book, OR crossed a 25% threshold.
  const triggered =
    input.isFirstSession ||
    crossedThreshold(input.prevProgressPercentage, input.newProgressPercentage);
  if (!triggered) return { ok: false, reason: 'no threshold crossed' };

  return { ok: true, bucket: bucketFor(input.newProgressPercentage) };
}

function crossedThreshold(prev: number, next: number): boolean {
  const thresholds = [25, 50, 75, 100];
  for (const t of thresholds) {
    if (prev < t && next >= t) return true;
  }
  return false;
}

export function bucketFor(pct: number): ReflectionBucket {
  if (pct < 15) return '0-15';
  if (pct < 40) return '15-40';
  if (pct < 70) return '40-70';
  if (pct < 90) return '70-90';
  return '90-100';
}

// ============================================================================
// Question fetch
// ============================================================================

/**
 * Get a reflection question for the given book + progress. Tries the cache
 * first via the RPC; if everything's been seen, calls the edge function which
 * generates one via Claude and caches it.
 */
export async function fetchReflectionQuestion(args: {
  userId: string;
  bookId: string;
  progressPercentage: number;
}): Promise<ReflectionQuestion | null> {
  const bucket = bucketFor(args.progressPercentage);

  // Try cache first.
  const { data, error } = await supabase.rpc('next_reflection_question', {
    p_user_id: args.userId,
    p_book_id: args.bookId,
    p_bucket: bucket,
  });
  if (!error) {
    const row = Array.isArray(data) ? data[0] : data;
    if (row) return row as ReflectionQuestion;
  } else {
    console.warn('next_reflection_question failed:', error.message);
  }

  // Cache miss → generate via edge function (it reads the user from the JWT).
  const { data: gen, error: genErr } = await supabase.functions.invoke(
    'generate-reflection-question',
    {
      body: {
        book_id: args.bookId,
        progress_percentage: args.progressPercentage,
      },
    }
  );
  if (genErr) {
    console.warn('generate-reflection-question failed:', genErr.message);
    return null;
  }
  const q = (gen as { question?: ReflectionQuestion } | null)?.question;
  return q ?? null;
}

/** Mark a question as seen by this user (whether answered or skipped). */
export async function markQuestionSeen(userId: string, questionId: string): Promise<void> {
  if (!questionId) return;
  const { error } = await supabase
    .from('user_seen_questions')
    .insert({ user_id: userId, question_id: questionId });
  if (error && error.code !== '23505') {
    console.warn('markQuestionSeen failed:', error.message);
  }
}

// ============================================================================
// Save / list
// ============================================================================

export type SaveReflectionResult =
  | { ok: true; reflection: Reflection }
  | { ok: false; error: string };

export async function saveReflection(args: {
  userId: string;
  sessionId: string;
  bookId: string;
  questionId: string | null;
  questionText: string;
  responseText: string;
  progressPercentage: number | null;
}): Promise<SaveReflectionResult> {
  const trimmed = args.responseText.trim();
  if (!trimmed) return { ok: false, error: 'Response is empty' };
  if (trimmed.length > 280) return { ok: false, error: 'Response is over 280 characters' };

  const { data, error } = await supabase
    .from('reflections')
    .insert({
      user_id: args.userId,
      session_id: args.sessionId,
      book_id: args.bookId,
      question_id: args.questionId,
      question_text: args.questionText,
      response_text: trimmed,
      progress_percentage: args.progressPercentage,
    })
    .select(
      'id, user_id, session_id, book_id, question_id, question_text, response_text, progress_percentage, created_at'
    )
    .single();

  if (error) {
    console.warn('saveReflection failed:', error.message);
    return { ok: false, error: error.message };
  }

  // A successful submission resets the skip counter.
  await supabase
    .from('users')
    .update({ reflection_skip_count: 0, reflection_cooloff_until: null })
    .eq('id', args.userId);

  // Mark the question as seen and bump last_reflection_shown_at.
  if (args.questionId) await markQuestionSeen(args.userId, args.questionId);
  await supabase
    .from('user_books')
    .update({ last_reflection_shown_at: new Date().toISOString() })
    .eq('user_id', args.userId)
    .eq('book_id', args.bookId);

  return { ok: true, reflection: data as Reflection };
}

/**
 * Increment the skip counter. Three skips in a row activates a 2-week cooloff;
 * the next successful save (in saveReflection) resets it.
 */
export async function recordReflectionSkip(userId: string): Promise<void> {
  const { data } = await supabase
    .from('users')
    .select('reflection_skip_count')
    .eq('id', userId)
    .maybeSingle();
  const next = ((data?.reflection_skip_count as number | null) ?? 0) + 1;
  const cooloffUntil =
    next >= 3
      ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString()
      : null;
  await supabase
    .from('users')
    .update({
      reflection_skip_count: next,
      reflection_cooloff_until: cooloffUntil,
    })
    .eq('id', userId);
}

/** All reflections this user has written for a given book, newest first. */
export async function getReflectionsForBook(
  userId: string,
  bookId: string
): Promise<Reflection[]> {
  const { data, error } = await supabase
    .from('reflections')
    .select(
      'id, user_id, session_id, book_id, question_id, question_text, response_text, progress_percentage, created_at'
    )
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .order('created_at', { ascending: false });
  if (error) {
    console.warn('getReflectionsForBook failed:', error.message);
    return [];
  }
  return (data as Reflection[]) ?? [];
}

/** Lookup the reflection (if any) for a list of session ids — used by feed. */
export async function getReflectionsBySessionIds(
  sessionIds: string[]
): Promise<Map<string, Reflection>> {
  if (sessionIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('reflections')
    .select(
      'id, user_id, session_id, book_id, question_id, question_text, response_text, progress_percentage, created_at'
    )
    .in('session_id', sessionIds);
  if (error) {
    console.warn('getReflectionsBySessionIds failed:', error.message);
    return new Map();
  }
  const map = new Map<string, Reflection>();
  for (const r of (data as Reflection[]) ?? []) {
    map.set(r.session_id, r);
  }
  return map;
}

/** Was this the user's first logged session for this book? */
export async function isFirstSessionForBook(
  userId: string,
  bookId: string,
  excludingSessionId?: string
): Promise<boolean> {
  let query = supabase
    .from('reading_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('book_id', bookId);
  if (excludingSessionId) query = query.neq('id', excludingSessionId);
  const { count, error } = await query;
  if (error) {
    console.warn('isFirstSessionForBook failed:', error.message);
    return false;
  }
  return (count ?? 0) === 0;
}
