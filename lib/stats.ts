import { supabase } from './supabase';

export type UserStats = {
  /** Pages including imported sessions. */
  total_pages: number;
  /** Verses including imported sessions. */
  total_verses: number;
  /** Real reading minutes — imports excluded (they have no real duration). */
  total_minutes: number;
  /** All sessions, including imports. */
  session_count: number;
  /** Subset of session_count that came from a Goodreads import. */
  imported_session_count: number;
  /** Average pace, computed from non-imported sessions only. */
  avg_pace: number | null;
  avg_verses_per_hour: number | null;
};

export type DailyPages = {
  day: string; // YYYY-MM-DD
  /** Includes imported pages so the heatmap reflects the full library. */
  pages: number;
  verses: number;
  /** Real reading time only (imports contribute 0). */
  minutes: number;
  session_count: number;
  /** Pages on this day that came from imports. <= pages. */
  imported_pages: number;
  imported_verses: number;
  imported_session_count: number;
};

export type WeeklyPages = {
  week_start: string; // YYYY-MM-DD (Monday)
  pages: number;
  verses: number;
  minutes: number;
  avg_pace: number | null;
  avg_verses_per_hour: number | null;
  imported_pages: number;
  imported_verses: number;
};

export type PersonalRecords = {
  max_pages_session: number;
  max_verses_session: number;
  longest_duration_min: number;
  fastest_pace: number | null;
  fastest_verses_per_hour: number | null;
  max_pages_week: number;
  max_verses_week: number;
  longest_streak_days: number;
};

// ---------- Date helpers ----------

/** Start of the ISO week (Monday 00:00 local) for a given date. */
export function startOfWeek(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  const day = out.getDay(); // 0=Sun..6=Sat
  const diff = (day + 6) % 7; // days since Monday
  out.setDate(out.getDate() - diff);
  return out;
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

export function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

export function toDateString(d: Date): string {
  // Local YYYY-MM-DD (avoids UTC off-by-one in browsers near midnight)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ---------- RPC wrappers ----------

export async function getUserStats(
  userId: string,
  start: Date,
  end: Date
): Promise<UserStats> {
  const { data, error } = await supabase.rpc('get_user_stats', {
    p_user_id: userId,
    p_start: start.toISOString(),
    p_end: end.toISOString(),
  });
  const empty: UserStats = {
    total_pages: 0,
    total_verses: 0,
    total_minutes: 0,
    session_count: 0,
    imported_session_count: 0,
    avg_pace: null,
    avg_verses_per_hour: null,
  };
  if (error) {
    console.warn('get_user_stats failed:', error.message);
    return empty;
  }
  // Defensive fill: the deployed RPC doesn't return imported_session_count
  // (only the unapplied bootstrap version did).
  const row: Partial<UserStats> | undefined = Array.isArray(data) ? data[0] : data;
  return {
    ...empty,
    ...(row ?? {}),
    imported_session_count: row?.imported_session_count ?? 0,
  };
}

export async function getDailyPages(
  userId: string,
  start: Date,
  end: Date
): Promise<DailyPages[]> {
  const { data, error } = await supabase.rpc('get_daily_pages', {
    p_user_id: userId,
    p_start: start.toISOString(),
    p_end: end.toISOString(),
  });
  if (error) {
    console.warn('get_daily_pages failed:', error.message);
    return [];
  }
  // Defensive fill so consumers can rely on the imported_* fields even if the
  // server hasn't picked up the bootstrap update yet.
  return ((data ?? []) as Partial<DailyPages>[]).map((r) => ({
    day: r.day ?? '',
    pages: r.pages ?? 0,
    verses: Number(r.verses ?? 0),
    minutes: r.minutes ?? 0,
    session_count: r.session_count ?? 0,
    imported_pages: r.imported_pages ?? 0,
    imported_verses: Number(r.imported_verses ?? 0),
    imported_session_count: r.imported_session_count ?? 0,
  }));
}

export async function getWeeklyPages(
  userId: string,
  start: Date,
  end: Date
): Promise<WeeklyPages[]> {
  const { data, error } = await supabase.rpc('get_weekly_pages', {
    p_user_id: userId,
    p_start: start.toISOString(),
    p_end: end.toISOString(),
  });
  if (error) {
    console.warn('get_weekly_pages failed:', error.message);
    return [];
  }
  return ((data ?? []) as Partial<WeeklyPages>[]).map((r) => ({
    week_start: r.week_start ?? '',
    pages: r.pages ?? 0,
    verses: Number(r.verses ?? 0),
    minutes: r.minutes ?? 0,
    avg_pace: r.avg_pace ?? null,
    avg_verses_per_hour: r.avg_verses_per_hour ?? null,
    imported_pages: r.imported_pages ?? 0,
    imported_verses: Number(r.imported_verses ?? 0),
  }));
}

export async function getPersonalRecords(userId: string): Promise<PersonalRecords> {
  const { data, error } = await supabase.rpc('get_personal_records', {
    p_user_id: userId,
  });
  if (error) {
    console.warn('get_personal_records failed:', error.message);
    return {
      max_pages_session: 0,
      max_verses_session: 0,
      longest_duration_min: 0,
      fastest_pace: null,
      fastest_verses_per_hour: null,
      max_pages_week: 0,
      max_verses_week: 0,
      longest_streak_days: 0,
    };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return (
    row ?? {
      max_pages_session: 0,
      max_verses_session: 0,
      longest_duration_min: 0,
      fastest_pace: null,
      fastest_verses_per_hour: null,
      max_pages_week: 0,
      max_verses_week: 0,
      longest_streak_days: 0,
    }
  );
}
