import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { milestoneReached, STREAK_MILESTONES } from './streaks';

describe('milestoneReached', () => {
  it('returns the milestone when a streak crosses it', () => {
    expect(milestoneReached(6, 7)).toBe(7);
    expect(milestoneReached(29, 30)).toBe(30);
    expect(milestoneReached(99, 100)).toBe(100);
    expect(milestoneReached(364, 365)).toBe(365);
  });

  it('returns null when no milestone is crossed', () => {
    expect(milestoneReached(0, 1)).toBeNull();
    expect(milestoneReached(7, 8)).toBeNull();
    expect(milestoneReached(365, 366)).toBeNull();
  });

  it('does not re-fire a milestone already reached', () => {
    expect(milestoneReached(7, 7)).toBeNull();
    expect(milestoneReached(30, 31)).toBeNull();
  });

  it('returns the lowest milestone when a jump crosses several', () => {
    expect(milestoneReached(0, 400)).toBe(7);
    expect(milestoneReached(10, 120)).toBe(30);
  });

  it('returns null when the streak resets or shrinks', () => {
    expect(milestoneReached(45, 0)).toBeNull();
    expect(milestoneReached(45, 44)).toBeNull();
  });

  it('keeps the tiers in ascending order (the loop relies on it)', () => {
    expect([...STREAK_MILESTONES]).toEqual([...STREAK_MILESTONES].sort((a, b) => a - b));
  });
});
