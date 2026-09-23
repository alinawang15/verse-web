import { supabase } from './supabase';

// ============================================================================
// Types
// ============================================================================

export type PaceStatus = 'on_track' | 'slightly_behind' | 'behind';

export type GoalProgress = {
  /** The goal year (e.g. 2026). */
  year: number;
  target_value: number;
  current_verses: number;
  /** Server-rounded to 1 decimal. Can exceed 100. */
  percentage: number;
  /** Year-end projection at current daily rate. */
  projected_total: number;
  /** True iff projected_total >= target_value. */
  on_track: boolean;
  /** Categorical bucket for the colored pace pill. */
  pace_status: PaceStatus;
  /** Verses/day needed from today to hit goal by Dec 31. 0 once goal is hit. */
  needed_per_day: number;
  /** Array of milestone strings already fired ("25", "50", "75", "100"). */
  milestones_hit: string[];
};

export type UserGoal = {
  id: string;
  user_id: string;
  year: number;
  goal_type: string;
  target_value: number;
  milestones_hit: string[];
  created_at: string;
  updated_at: string;
};

// ============================================================================
// Preset options surfaced in onboarding + the edit sheet.
// ============================================================================

export type GoalPreset = {
  value: number;
  label: string;
  hint: string;
};

export const GOAL_PRESETS: GoalPreset[] = [
  { value: 2500, label: '2,500 verses', hint: '~10 verses/day, casual reader' },
  { value: 5000, label: '5,000 verses', hint: '~14 verses/day, steady habit' },
  { value: 10000, label: '10,000 verses', hint: '~27 verses/day, committed reader' },
  { value: 20000, label: '20,000 verses', hint: '~55 verses/day, voracious reader' },
];

/** Default goal applied when the user skips onboarding without choosing one. */
export const DEFAULT_GOAL = 5000;

// ============================================================================
// RPC wrappers
// ============================================================================

/**
 * Loads the current year's annual goal + computed progress for a user.
 * Returns `null` when the user hasn't set a goal yet — UI should render a
 * "Set goal" CTA in that case rather than a 0% ring.
 */
export async function getAnnualGoalProgress(
  userId: string
): Promise<GoalProgress | null> {
  const { data, error } = await supabase.rpc('get_annual_goal_progress', {
    p_user_id: userId,
  });
  if (error) {
    console.warn('get_annual_goal_progress failed:', error.message);
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    year: row.year,
    target_value: Number(row.target_value),
    current_verses: Number(row.current_verses ?? 0),
    percentage: Number(row.percentage ?? 0),
    projected_total: Number(row.projected_total ?? 0),
    on_track: Boolean(row.on_track),
    pace_status: (row.pace_status as PaceStatus) ?? 'behind',
    needed_per_day: Number(row.needed_per_day ?? 0),
    milestones_hit: normalizeMilestones(row.milestones_hit),
  };
}

export type SetGoalResult =
  | { ok: true; goal: UserGoal }
  | { ok: false; error: string };

/**
 * Upserts the user's goal for the given year. Default year is current year.
 * Re-running with the same target is a no-op modulo `updated_at`.
 *
 * Returns a discriminated result so callers can surface the real failure
 * reason — common cases are "user_goals table doesn't exist yet" (migration
 * not applied) or RLS denial.
 */
export async function setAnnualGoal(
  userId: string,
  targetValue: number,
  year: number = new Date().getFullYear()
): Promise<SetGoalResult> {
  const target = Math.max(1, Math.round(targetValue));
  const { data, error } = await supabase
    .from('user_goals')
    .upsert(
      {
        user_id: userId,
        year,
        goal_type: 'annual_verses',
        target_value: target,
      },
      { onConflict: 'user_id,year,goal_type' }
    )
    .select(
      'id, user_id, year, goal_type, target_value, milestones_hit, created_at, updated_at'
    )
    .single();
  if (error) {
    console.warn('setAnnualGoal failed:', error);
    return { ok: false, error: error.message ?? 'Unknown error' };
  }
  if (!data) {
    return { ok: false, error: 'No row returned from upsert' };
  }
  return {
    ok: true,
    goal: {
      ...(data as UserGoal),
      milestones_hit: normalizeMilestones(data.milestones_hit),
    },
  };
}

/**
 * Returns last year's goal so the year-rollover modal can suggest carrying
 * the same target forward. Returns `null` if there wasn't one.
 */
export async function getPreviousYearGoal(userId: string): Promise<UserGoal | null> {
  const lastYear = new Date().getFullYear() - 1;
  const { data, error } = await supabase
    .from('user_goals')
    .select(
      'id, user_id, year, goal_type, target_value, milestones_hit, created_at, updated_at'
    )
    .eq('user_id', userId)
    .eq('year', lastYear)
    .eq('goal_type', 'annual_verses')
    .maybeSingle();
  if (error) {
    console.warn('getPreviousYearGoal failed:', error.message);
    return null;
  }
  if (!data) return null;
  return {
    ...(data as UserGoal),
    milestones_hit: normalizeMilestones(data.milestones_hit),
  };
}

// ============================================================================
// Smart suggestion based on imported reading history.
// ============================================================================

/**
 * Suggest an annual goal based on the user's prior reading history (most
 * useful right after a Goodreads import). Math:
 *
 *   total_verses_in_imports / years_of_history → average annual verses
 *
 * Then we round up to the nearest preset to land on a familiar target.
 * Returns `null` when there isn't enough data to suggest anything sensible.
 */
export async function suggestGoalFromHistory(
  userId: string
): Promise<number | null> {
  const { data, error } = await supabase
    .from('reading_sessions')
    .select('verses, created_at')
    .eq('user_id', userId)
    .not('verses', 'is', null);
  if (error || !data || data.length === 0) return null;

  let total = 0;
  let earliest = Infinity;
  let latest = -Infinity;
  for (const r of data) {
    const v = Number(r.verses);
    if (!Number.isFinite(v) || v <= 0) continue;
    total += v;
    const t = new Date(r.created_at as string).getTime();
    if (t < earliest) earliest = t;
    if (t > latest) latest = t;
  }
  if (total <= 0 || !Number.isFinite(earliest)) return null;

  // Span in years, floored at ~1 month so a fresh import doesn't divide by zero.
  const spanMs = Math.max(latest - earliest, 30 * 24 * 60 * 60 * 1000);
  const years = Math.max(spanMs / (365 * 24 * 60 * 60 * 1000), 1 / 12);
  const annual = total / years;

  return roundToPreset(annual);
}

/**
 * Snap an arbitrary number to the nearest preset value, with a slight upward
 * bias so the suggestion feels aspirational rather than stingy. Numbers above
 * the largest preset get rounded to the nearest 1,000.
 */
export function roundToPreset(n: number): number {
  if (n <= 0) return GOAL_PRESETS[0].value;
  const top = GOAL_PRESETS[GOAL_PRESETS.length - 1].value;
  if (n >= top) return Math.round(n / 1000) * 1000;
  // Aspirational rounding: pick the smallest preset >= 0.85 * n.
  for (const p of GOAL_PRESETS) {
    if (p.value >= n * 0.85) return p.value;
  }
  return GOAL_PRESETS[GOAL_PRESETS.length - 1].value;
}

// ============================================================================
// Pure helpers (used by client components for live recomputation between
// RPC calls — avoids a round-trip when the user logs a session).
// ============================================================================

// Whole-day index of a local calendar date. Counting in UTC keeps every day
// 24 hours long; subtracting local timestamps is off by one around DST changes.
function calendarDay(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) / 86400000;
}

/** Day-of-year as a 1-indexed integer. Jan 1 = 1. */
export function dayOfYear(date: Date = new Date()): number {
  const y = date.getFullYear();
  return calendarDay(y, date.getMonth(), date.getDate()) - calendarDay(y, 0, 0);
}

/** Days remaining in the current year (inclusive of today). */
export function daysRemainingInYear(date: Date = new Date()): number {
  const y = date.getFullYear();
  return calendarDay(y, 11, 31) - calendarDay(y, date.getMonth(), date.getDate()) + 1;
}

/** Categorical pace bucket — mirrors the SQL CASE in get_annual_goal_progress. */
export function computePaceStatus(
  current: number,
  target: number,
  date: Date = new Date()
): PaceStatus {
  if (target <= 0) return 'behind';
  const expected = target * (dayOfYear(date) / 365);
  if (current >= expected) return 'on_track';
  if (current >= expected * 0.85) return 'slightly_behind';
  return 'behind';
}

/** Verses-per-day needed from `date` to hit `target` by Dec 31. */
export function neededPerDay(
  current: number,
  target: number,
  date: Date = new Date()
): number {
  if (current >= target) return 0;
  const remaining = target - current;
  return Math.ceil(remaining / daysRemainingInYear(date));
}

function normalizeMilestones(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => (typeof v === 'string' ? v : String(v)))
    .filter((v) => /^\d+$/.test(v));
}
