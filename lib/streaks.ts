import { supabase } from './supabase';

export type StreakRow = {
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
  streak_freeze_used_at: string | null;
};

const EMPTY_STREAK: StreakRow = {
  current_streak: 0,
  longest_streak: 0,
  last_active_date: null,
  streak_freeze_used_at: null,
};

export async function getStreak(userId: string): Promise<StreakRow> {
  const { data, error } = await supabase
    .from('user_streaks')
    .select('current_streak, longest_streak, last_active_date, streak_freeze_used_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('getStreak failed:', error.message);
    return EMPTY_STREAK;
  }
  return (data as StreakRow) ?? EMPTY_STREAK;
}

// Persist the user's IANA timezone so server-side streak math (nightly sweep,
// at-risk notif) runs in their wall clock, not UTC. Cheap upsert — safe to
// call on every app open from `store/auth`.
export async function syncUserTimezone(userId: string): Promise<void> {
  let tz = 'UTC';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    /* fall back to UTC */
  }
  const { error } = await supabase
    .from('users')
    .update({ timezone: tz })
    .eq('id', userId);
  if (error) console.warn('syncUserTimezone failed:', error.message);
}

// Milestone tiers — keep in lockstep with `award_streak_badges` in the
// 20260424000011_streaks migration and with computeBadges in lib/profile.ts.
export const STREAK_MILESTONES = [7, 30, 100, 365] as const;
export type StreakMilestone = (typeof STREAK_MILESTONES)[number];

export function milestoneReached(
  prevStreak: number,
  nextStreak: number
): StreakMilestone | null {
  for (const m of STREAK_MILESTONES) {
    if (prevStreak < m && nextStreak >= m) return m;
  }
  return null;
}
