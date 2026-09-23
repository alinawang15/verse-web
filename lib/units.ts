'use client';

import { useState, useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * Format a verse count for display. `<1 verse` avoids rendering `0 verses`
 * for nonzero-but-tiny sessions, which reads as a bug to users.
 */
export function formatVerses(value: number | null | undefined, opts: { abbreviated?: boolean } = {}): string {
  const abbr = opts.abbreviated ?? false;
  if (value == null || !Number.isFinite(value)) return abbr ? '- v' : '-';
  if (value > 0 && value < 1) return abbr ? '<1 v' : '<1 verse';
  const rounded = Math.round(value * 10) / 10;
  const intish = Number.isInteger(rounded);
  const shown = intish ? rounded.toFixed(0) : rounded.toFixed(1);
  if (abbr) return `${shown} v`;
  return `${shown} ${rounded === 1 ? 'verse' : 'verses'}`;
}

export function formatVersesPerHour(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-';
  const rounded = Math.round(value * 10) / 10;
  return `${rounded.toFixed(1)} v/hr`;
}

// One-time dismissal flag for the "what's a verse?" onboarding tooltip.
// On web this is a plain localStorage value (was AsyncStorage + zustand on native).
const TOOLTIP_KEY = 'verse/has-seen-verses-tooltip';

export function hasSeenVersesTooltip(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(TOOLTIP_KEY) === '1';
  } catch {
    return true;
  }
}

export function markVersesTooltipSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOOLTIP_KEY, '1');
  } catch {
    // ignore (private mode / storage disabled)
  }
}

/** React hook wrapper around the tooltip-seen flag. */
export function useVersesTooltip() {
  // Server snapshot is "seen" so the tooltip never flashes during SSR.
  const stored = useSyncExternalStore(noopSubscribe, hasSeenVersesTooltip, () => true);
  const [markedNow, setMarkedNow] = useState(false);
  return {
    hasSeenVersesTooltip: stored || markedNow,
    markTooltipSeen: () => {
      markVersesTooltipSeen();
      setMarkedNow(true);
    },
  };
}
