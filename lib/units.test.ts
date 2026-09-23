import { describe, expect, it } from 'vitest';
import { formatVerses, formatVersesPerHour } from './units';

describe('formatVerses', () => {
  it('shows a dash for missing or non-finite values', () => {
    expect(formatVerses(null)).toBe('-');
    expect(formatVerses(undefined)).toBe('-');
    expect(formatVerses(Number.NaN)).toBe('-');
    expect(formatVerses(Number.POSITIVE_INFINITY)).toBe('-');
    expect(formatVerses(null, { abbreviated: true })).toBe('- v');
  });

  it('shows <1 for tiny nonzero values instead of 0', () => {
    expect(formatVerses(0.3)).toBe('<1 verse');
    expect(formatVerses(0.99, { abbreviated: true })).toBe('<1 v');
  });

  it('shows zero as 0 verses', () => {
    expect(formatVerses(0)).toBe('0 verses');
  });

  it('uses the singular only for exactly 1', () => {
    expect(formatVerses(1)).toBe('1 verse');
    expect(formatVerses(1.04)).toBe('1 verse');
    expect(formatVerses(1.5)).toBe('1.5 verses');
    expect(formatVerses(2)).toBe('2 verses');
  });

  it('rounds to one decimal and drops a trailing .0', () => {
    expect(formatVerses(12.34)).toBe('12.3 verses');
    expect(formatVerses(12.96)).toBe('13 verses');
    expect(formatVerses(250)).toBe('250 verses');
  });

  it('abbreviates with a v suffix', () => {
    expect(formatVerses(42.25, { abbreviated: true })).toBe('42.3 v');
    expect(formatVerses(3, { abbreviated: true })).toBe('3 v');
  });
});

describe('formatVersesPerHour', () => {
  it('shows a dash for missing values', () => {
    expect(formatVersesPerHour(null)).toBe('-');
    expect(formatVersesPerHour(Number.NaN)).toBe('-');
  });

  it('always shows one decimal', () => {
    expect(formatVersesPerHour(30)).toBe('30.0 v/hr');
    expect(formatVersesPerHour(12.345)).toBe('12.3 v/hr');
  });
});
