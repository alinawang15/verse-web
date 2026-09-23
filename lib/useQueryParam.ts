'use client';

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * Read a query-string param on the client without `useSearchParams()`, which
 * would force a Suspense boundary on these statically rendered pages. Returns
 * null during SSR and hydration, then the real value.
 */
export function useQueryParam(name: string): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).get(name),
    () => null
  );
}
