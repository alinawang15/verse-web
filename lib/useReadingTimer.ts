'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type TimerState = 'idle' | 'running' | 'paused';

/**
 * Timestamp-based reading timer. `elapsedMs` is computed from
 * `Date.now() - startedAt`, not by counting interval ticks, so it survives tab
 * backgrounding and browser timer throttling. Web port of the RN hook — the
 * only change is resyncing on `visibilitychange`/`focus` instead of AppState.
 */
export function useReadingTimer() {
  const [state, setState] = useState<TimerState>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);

  const startedAtRef = useRef<number | null>(null);
  const accumulatedRef = useRef(0);
  const stateRef = useRef<TimerState>('idle');
  stateRef.current = state;

  const compute = useCallback(() => {
    const base = accumulatedRef.current;
    if (startedAtRef.current != null) {
      return base + (Date.now() - startedAtRef.current);
    }
    return base;
  }, []);

  const start = useCallback(() => {
    startedAtRef.current = Date.now();
    accumulatedRef.current = 0;
    setState('running');
    setElapsedMs(0);
  }, []);

  const pause = useCallback(() => {
    if (startedAtRef.current != null) {
      accumulatedRef.current += Date.now() - startedAtRef.current;
      startedAtRef.current = null;
    }
    setElapsedMs(accumulatedRef.current);
    setState('paused');
  }, []);

  const resume = useCallback(() => {
    if (startedAtRef.current == null) {
      startedAtRef.current = Date.now();
    }
    setState('running');
  }, []);

  const stop = useCallback((): number => {
    const final = compute();
    accumulatedRef.current = final;
    startedAtRef.current = null;
    setElapsedMs(final);
    setState('idle');
    return final;
  }, [compute]);

  const reset = useCallback(() => {
    startedAtRef.current = null;
    accumulatedRef.current = 0;
    setElapsedMs(0);
    setState('idle');
  }, []);

  // Tick while running. Value is computed from timestamps, so a missed/throttled
  // tick doesn't drift the display.
  useEffect(() => {
    if (state !== 'running') return undefined;
    setElapsedMs(compute());
    const id = setInterval(() => setElapsedMs(compute()), 500);
    return () => clearInterval(id);
  }, [state, compute]);

  // Re-sync when the tab returns to foreground.
  useEffect(() => {
    const resync = () => {
      if (stateRef.current === 'running') setElapsedMs(compute());
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') resync();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', resync);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', resync);
    };
  }, [compute]);

  return { state, elapsedMs, start, pause, resume, stop, reset };
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  const mm = m.toString().padStart(2, '0');
  const ss = s.toString().padStart(2, '0');
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const mRem = (m % 60).toString().padStart(2, '0');
    return `${h}:${mRem}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function elapsedMinutes(ms: number): number {
  return Math.max(1, Math.round(ms / 60000));
}
