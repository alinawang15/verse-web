import { beforeEach, describe, expect, it, vi } from 'vitest';

const from = vi.fn();
vi.mock('./supabase', () => ({ supabase: { from: (...args: unknown[]) => from(...args) } }));

import {
  computePaceStatus,
  dayOfYear,
  daysRemainingInYear,
  GOAL_PRESETS,
  neededPerDay,
  roundToPreset,
  suggestGoalFromHistory,
} from './goals';

const local = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h);

describe('dayOfYear', () => {
  it('counts Jan 1 as day 1 and Dec 31 as day 365', () => {
    expect(dayOfYear(local(2026, 1, 1))).toBe(1);
    expect(dayOfYear(local(2026, 12, 31, 23))).toBe(365);
  });

  it('handles leap years', () => {
    expect(dayOfYear(local(2028, 3, 1))).toBe(61);
    expect(dayOfYear(local(2028, 12, 31))).toBe(366);
  });

  it('is correct at local midnight after the spring DST change', () => {
    // 2026-03-10 is day 31 + 28 + 10 = 69, including the 23-hour day on Mar 8.
    expect(dayOfYear(local(2026, 3, 10))).toBe(69);
    expect(dayOfYear(local(2026, 3, 10, 0))).toBe(dayOfYear(local(2026, 3, 10, 23)));
  });
});

describe('daysRemainingInYear', () => {
  it('counts today, so Dec 31 has 1 day left', () => {
    expect(daysRemainingInYear(local(2026, 12, 31))).toBe(1);
    expect(daysRemainingInYear(local(2026, 12, 31, 18))).toBe(1);
    expect(daysRemainingInYear(local(2026, 12, 30))).toBe(2);
  });

  it('counts the whole year on Jan 1', () => {
    expect(daysRemainingInYear(local(2026, 1, 1))).toBe(365);
    expect(daysRemainingInYear(local(2028, 1, 1))).toBe(366);
  });

  it('is correct at local midnight after the spring DST change', () => {
    // 2026-03-10 is day 69 of 365, so 297 days remain including today.
    expect(daysRemainingInYear(local(2026, 3, 10))).toBe(297);
    expect(daysRemainingInYear(local(2026, 3, 10, 0))).toBe(daysRemainingInYear(local(2026, 3, 10, 23)));
  });

  it('agrees with dayOfYear on every day, at any time, across DST', () => {
    for (let d = local(2026, 1, 1); d.getFullYear() === 2026; d = local(2026, d.getMonth() + 1, d.getDate() + 1)) {
      for (const hour of [0, 12, 23]) {
        const at = local(2026, d.getMonth() + 1, d.getDate(), hour);
        expect(dayOfYear(at) + daysRemainingInYear(at)).toBe(366);
      }
    }
  });
});

describe('computePaceStatus', () => {
  // Day 73 of 365 (2026-03-14): 20% of the year has elapsed.
  const date = local(2026, 3, 14, 12);

  it('is on_track at or above the expected pace', () => {
    expect(computePaceStatus(1000, 5000, date)).toBe('on_track');
    expect(computePaceStatus(4000, 5000, date)).toBe('on_track');
  });

  it('is slightly_behind within 85% of the expected pace', () => {
    expect(computePaceStatus(850, 5000, date)).toBe('slightly_behind');
    expect(computePaceStatus(999, 5000, date)).toBe('slightly_behind');
  });

  it('is behind below 85% of the expected pace', () => {
    expect(computePaceStatus(849, 5000, date)).toBe('behind');
    expect(computePaceStatus(0, 5000, date)).toBe('behind');
  });

  it('treats a non-positive target as behind', () => {
    expect(computePaceStatus(100, 0, date)).toBe('behind');
  });
});

describe('neededPerDay', () => {
  it('is 0 once the goal is met', () => {
    expect(neededPerDay(5000, 5000, local(2026, 6, 1))).toBe(0);
    expect(neededPerDay(6000, 5000, local(2026, 6, 1))).toBe(0);
  });

  it('spreads the remainder over the days left, rounding up', () => {
    // 2026-12-22: 10 days left including today.
    expect(neededPerDay(4900, 5000, local(2026, 12, 22))).toBe(10);
    expect(neededPerDay(4901, 5000, local(2026, 12, 22))).toBe(10);
    expect(neededPerDay(4891, 5000, local(2026, 12, 22))).toBe(11);
  });

  it('needs the whole remainder on the last day', () => {
    expect(neededPerDay(4000, 5000, local(2026, 12, 31, 20))).toBe(1000);
  });
});

describe('roundToPreset', () => {
  it('uses the smallest preset for non-positive input', () => {
    expect(roundToPreset(0)).toBe(GOAL_PRESETS[0].value);
    expect(roundToPreset(-50)).toBe(GOAL_PRESETS[0].value);
  });

  it('picks the smallest preset at or above 85% of the input', () => {
    expect(roundToPreset(1000)).toBe(2500);
    expect(roundToPreset(2900)).toBe(2500); // 0.85 * 2900 = 2465
    expect(roundToPreset(3000)).toBe(5000); // 0.85 * 3000 = 2550
    expect(roundToPreset(11000)).toBe(10000);
    expect(roundToPreset(12000)).toBe(20000);
  });

  it('rounds to the nearest 1,000 at or above the top preset', () => {
    expect(roundToPreset(20000)).toBe(20000);
    expect(roundToPreset(23456)).toBe(23000);
    expect(roundToPreset(23500)).toBe(24000);
  });
});

describe('suggestGoalFromHistory', () => {
  // Mimics supabase.from(...).select(...).eq(...).not(...) resolving to a result.
  function mockSessions(result: { data: unknown; error: unknown }) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      not: () => Promise.resolve(result),
    };
    from.mockReturnValue(chain);
  }

  beforeEach(() => from.mockReset());

  it('returns null with no sessions or on error', async () => {
    mockSessions({ data: [], error: null });
    expect(await suggestGoalFromHistory('u1')).toBeNull();
    mockSessions({ data: null, error: { message: 'boom' } });
    expect(await suggestGoalFromHistory('u1')).toBeNull();
  });

  it('annualizes verses over the span of history', async () => {
    // 4,000 verses over two years -> 2,000/year -> 2,500 preset.
    mockSessions({
      data: [
        { verses: 1500, created_at: '2024-09-01T12:00:00Z' },
        { verses: '2500', created_at: '2026-09-01T12:00:00Z' },
      ],
      error: null,
    });
    expect(await suggestGoalFromHistory('u1')).toBe(2500);
  });

  it('floors the span at one month so a fresh import does not explode', async () => {
    // 1,000 verses in one day -> treated as 1,000/month -> ~12,000/year.
    mockSessions({ data: [{ verses: 1000, created_at: '2026-09-01T12:00:00Z' }], error: null });
    expect(await suggestGoalFromHistory('u1')).toBe(20000);
  });

  it('ignores zero, negative, and non-numeric verses', async () => {
    mockSessions({
      data: [
        { verses: 0, created_at: '2020-01-01T00:00:00Z' },
        { verses: -5, created_at: '2020-01-01T00:00:00Z' },
        { verses: 'abc', created_at: '2020-01-01T00:00:00Z' },
      ],
      error: null,
    });
    expect(await suggestGoalFromHistory('u1')).toBeNull();
  });
});
