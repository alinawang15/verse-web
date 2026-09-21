import { supabase } from './supabase';

export type SessionFormat = 'paperback' | 'hardcover' | 'kindle' | 'audiobook' | 'pdf';

export type LogSessionInput = {
  userId: string;
  bookId: string;
  startPage: number | null;
  endPage: number | null;
  durationMinutes: number;
  format: SessionFormat | null;
  note: string | null;
  rating: number | null;
  /** True when captured with the live reading timer. */
  isLive?: boolean;
};

function makeClientId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Web session logger — a direct insert (the RN app routes this through an
 * offline queue keyed by client_id; on web we write straight to Supabase but
 * keep the client_id idempotency key so retries can't duplicate).
 *
 * Ordering matters: mark the book "reading" first so the book_started
 * feed_event emits, then insert the session (its trigger emits the session
 * event and dedupes the just-emitted start within 5 minutes). Finally advance
 * current_page. `pages_read`, `pages_per_hour`, and `verses` are computed by
 * DB triggers/generated columns, so we don't send them.
 */
export async function logSession(input: LogSessionInput): Promise<{ ok: true } | { ok: false; message: string }> {
  const { userId, bookId, startPage, endPage, durationMinutes, format, note, rating, isLive } = input;

  // Ensure the book is on the shelf and marked as reading.
  const { data: existing } = await supabase
    .from('user_books')
    .select('user_id, status')
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .maybeSingle();

  if (!existing) {
    await supabase.from('user_books').insert({
      user_id: userId,
      book_id: bookId,
      status: 'reading',
      current_page: 0,
      started_at: new Date().toISOString(),
    });
  } else if (existing.status !== 'reading' && existing.status !== 'finished') {
    await supabase
      .from('user_books')
      .update({ status: 'reading', started_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('book_id', bookId);
  }

  const { error } = await supabase.from('reading_sessions').insert({
    user_id: userId,
    book_id: bookId,
    start_page: startPage,
    end_page: endPage,
    duration_minutes: durationMinutes,
    format,
    note: note?.trim() ? note.trim() : null,
    rating,
    is_live: isLive ?? false,
    is_estimated: false,
    client_id: makeClientId(),
  });

  if (error) return { ok: false, message: error.message };

  // Advance the shelf's current_page to the furthest page reached.
  if (endPage != null) {
    await supabase
      .from('user_books')
      .update({ current_page: endPage })
      .eq('user_id', userId)
      .eq('book_id', bookId)
      .lt('current_page', endPage);

    // Auto-finish: reaching the last page marks the book finished. Finishing is
    // never a manual toggle, so this is the only path to "finished".
    const { data: bk } = await supabase.from('books').select('total_pages').eq('id', bookId).maybeSingle();
    const total = (bk?.total_pages as number | null) ?? null;
    if (total && endPage >= total) {
      await supabase
        .from('user_books')
        .update({ status: 'finished', finished_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('book_id', bookId)
        .neq('status', 'finished');
    }
  }

  return { ok: true };
}
