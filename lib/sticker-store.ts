import { supabase } from './supabase';
import { getSticker, type Sticker } from './stickers';

export type StickerCounts = Record<number, number>;

/** Map of sticker_id -> how many the user owns. Empty on error/none. */
export async function getStickerCounts(userId: string): Promise<StickerCounts> {
  const { data, error } = await supabase
    .from('user_stickers')
    .select('sticker_id, count')
    .eq('user_id', userId);
  if (error) {
    console.warn('getStickerCounts failed:', error.message);
    return {};
  }
  const out: StickerCounts = {};
  for (const row of (data ?? []) as { sticker_id: number; count: number }[]) {
    out[row.sticker_id] = row.count;
  }
  return out;
}

/**
 * Open the sticker pack for one of the caller's own session feed events. The
 * draw happens server-side in the pull_sticker RPC (supabase/stickers.sql);
 * calling it again for the same event returns the same sticker.
 */
export async function pullSticker(
  feedEventId: string
): Promise<{ ok: true; sticker: Sticker } | { ok: false; message: string }> {
  const { data, error } = await supabase.rpc('pull_sticker', { p_feed_event_id: feedEventId });
  if (error) return { ok: false, message: error.message };
  const sticker = getSticker(data as number);
  if (!sticker) return { ok: false, message: 'Unknown sticker' };
  return { ok: true, sticker };
}
