import { supabase } from './supabase';

export type FeedbackCategory = 'idea' | 'bug' | 'praise' | 'other';

export async function submitFeedback(
  userId: string,
  category: FeedbackCategory,
  message: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const trimmed = message.trim();
  if (!trimmed) return { ok: false, message: 'Please write something first.' };
  const { error } = await supabase
    .from('feedback')
    .insert({ user_id: userId, category, message: trimmed });
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}
