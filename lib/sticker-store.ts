import { supabase } from './supabase';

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

/** Persist a pull (atomic increment via RPC). */
export async function recordStickerPull(stickerId: number): Promise<boolean> {
  const { error } = await supabase.rpc('record_sticker_pull', { p_sticker_id: stickerId });
  if (error) {
    console.warn('recordStickerPull failed:', error.message);
    return false;
  }
  return true;
}
