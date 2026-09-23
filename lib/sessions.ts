import { supabase } from './supabase';

export type SessionFormat = 'paperback' | 'hardcover' | 'kindle' | 'audiobook' | 'pdf';

export type LogSessionInput = {
  bookId: string;
  startPage: number | null;
  endPage: number | null;
  durationMinutes: number;
  format: SessionFormat | null;
  note: string | null;
  rating: number | null;
  /** True when captured with the live reading timer. */
  isLive?: boolean;
  /**
   * Idempotency key. Create one per logging attempt (see makeClientId) and
   * reuse it when retrying, so a request that committed but whose response was
   * lost can't log the session twice.
   */
  clientId: string;
};

export function makeClientId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Logs a reading session via the log_reading_session RPC, which in one
 * transaction puts the book on the shelf as "reading", inserts the session,
 * advances current_page, and auto-finishes the book on its last page. The
 * user is taken from the auth session server-side. `pages_read`,
 * `pages_per_hour`, and `verses` are computed by the database.
 */
export async function logSession(input: LogSessionInput): Promise<{ ok: true } | { ok: false; message: string }> {
  const { bookId, startPage, endPage, durationMinutes, format, note, rating, isLive, clientId } = input;

  const { error } = await supabase.rpc('log_reading_session', {
    p_book_id: bookId,
    p_duration_minutes: durationMinutes,
    p_client_id: clientId,
    p_is_live: isLive ?? false,
    p_start_page: startPage ?? undefined,
    p_end_page: endPage ?? undefined,
    p_format: format ?? undefined,
    p_note: note ?? undefined,
    p_rating: rating ?? undefined,
  });

  if (error) return { ok: false, message: error.message };
  return { ok: true };
}
