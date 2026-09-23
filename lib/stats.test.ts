import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./supabase', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));

import {
  addDays,
  getDailyPages,
  getPersonalRecords,
  getUserStats,
  getWeeklyPages,
  startOfDay,
  startOfWeek,
  toDateString,
} from './stats';

// Local-time constructor so tests read like calendar dates (TZ is pinned in
// vitest.config.mts).
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('date helpers', () => {
  it('startOfWeek returns Monday 00:00 local', () => {
    // Wed 2026-09-23 15:30 -> Mon 2026-09-21
    expect(startOfWeek(local(2026, 9, 23, 15, 30))).toEqual(local(2026, 9, 21));
    // Monday itself stays put
    expect(startOfWeek(local(2026, 9, 21, 9))).toEqual(local(2026, 9, 21));
    // Sunday belongs to the week that started six days earlier
    expect(startOfWeek(local(2026, 9, 27, 23, 59))).toEqual(local(2026, 9, 21));
  });

  it('startOfWeek crosses month and year boundaries', () => {
    expect(startOfWeek(local(2026, 1, 1))).toEqual(local(2025, 12, 29));
  });

  it('startOfWeek does not mutate its input', () => {
    const d = local(2026, 9, 23, 15);
    startOfWeek(d);
    expect(d).toEqual(local(2026, 9, 23, 15));
  });

  it('addDays keeps local wall-clock time across DST changes', () => {
    // US DST starts 2026-03-08 and ends 2026-11-01.
    expect(addDays(local(2026, 3, 7, 12), 1)).toEqual(local(2026, 3, 8, 12));
    expect(addDays(local(2026, 10, 31, 12), 1)).toEqual(local(2026, 11, 1, 12));
    expect(addDays(local(2026, 3, 1), -1)).toEqual(local(2026, 2, 28));
  });

  it('startOfDay zeroes the time', () => {
    expect(startOfDay(local(2026, 9, 23, 23, 59))).toEqual(local(2026, 9, 23));
  });

  it('toDateString formats the local date, not the UTC one', () => {
    // 22:30 in New York is already the next day in UTC.
    expect(toDateString(local(2026, 9, 23, 22, 30))).toBe('2026-09-23');
    expect(toDateString(local(2026, 1, 5))).toBe('2026-01-05');
  });
});

describe('RPC wrappers', () => {
  const start = local(2026, 9, 21);
  const end = local(2026, 9, 28);

  beforeEach(() => {
    rpc.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('getUserStats sends ISO bounds and fills imported_session_count', async () => {
    rpc.mockResolvedValue({
      data: [{ total_pages: 120, total_verses: 96.5, total_minutes: 180, session_count: 4, avg_pace: 0.7, avg_verses_per_hour: 32 }],
      error: null,
    });
    const stats = await getUserStats('u1', start, end);
    expect(rpc).toHaveBeenCalledWith('get_user_stats', {
      p_user_id: 'u1',
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    });
    expect(stats).toEqual({
      total_pages: 120,
      total_verses: 96.5,
      total_minutes: 180,
      session_count: 4,
      imported_session_count: 0,
      avg_pace: 0.7,
      avg_verses_per_hour: 32,
    });
  });

  it('getUserStats keeps imported_session_count when the RPC returns it', async () => {
    rpc.mockResolvedValue({ data: [{ session_count: 5, imported_session_count: 2 }], error: null });
    const stats = await getUserStats('u1', start, end);
    expect(stats.session_count).toBe(5);
    expect(stats.imported_session_count).toBe(2);
  });

  it('getUserStats returns zeros on an empty result or an error', async () => {
    const zero = {
      total_pages: 0,
      total_verses: 0,
      total_minutes: 0,
      session_count: 0,
      imported_session_count: 0,
      avg_pace: null,
      avg_verses_per_hour: null,
    };
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await getUserStats('u1', start, end)).toEqual(zero);
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect(await getUserStats('u1', start, end)).toEqual(zero);
  });

  it('getDailyPages fills missing fields and coerces numeric strings', async () => {
    // Postgres numeric columns arrive as strings through PostgREST.
    rpc.mockResolvedValue({ data: [{ day: '2026-09-21', pages: 30, verses: '24.5', minutes: 45, session_count: 1 }], error: null });
    expect(await getDailyPages('u1', start, end)).toEqual([
      {
        day: '2026-09-21',
        pages: 30,
        verses: 24.5,
        minutes: 45,
        session_count: 1,
        imported_pages: 0,
        imported_verses: 0,
        imported_session_count: 0,
      },
    ]);
  });

  it('getDailyPages returns [] on error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect(await getDailyPages('u1', start, end)).toEqual([]);
  });

  it('getWeeklyPages fills missing fields and keeps null paces', async () => {
    rpc.mockResolvedValue({ data: [{ week_start: '2026-09-21', pages: 90, verses: '70', minutes: 0 }], error: null });
    expect(await getWeeklyPages('u1', start, end)).toEqual([
      {
        week_start: '2026-09-21',
        pages: 90,
        verses: 70,
        minutes: 0,
        avg_pace: null,
        avg_verses_per_hour: null,
        imported_pages: 0,
        imported_verses: 0,
      },
    ]);
  });

  it('getPersonalRecords returns the first row, or zeros when there is none', async () => {
    const row = {
      max_pages_session: 80,
      max_verses_session: 64,
      longest_duration_min: 120,
      fastest_pace: 1.2,
      fastest_verses_per_hour: 50,
      max_pages_week: 300,
      max_verses_week: 240,
      longest_streak_days: 12,
    };
    rpc.mockResolvedValue({ data: [row], error: null });
    expect(await getPersonalRecords('u1')).toEqual(row);

    rpc.mockResolvedValue({ data: [], error: null });
    expect((await getPersonalRecords('u1')).max_pages_session).toBe(0);

    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect((await getPersonalRecords('u1')).fastest_pace).toBeNull();
  });
});
