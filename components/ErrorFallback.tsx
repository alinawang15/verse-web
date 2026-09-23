'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { Button } from './ui/Button';

type Props = {
  error: Error & { digest?: string };
  retry: () => void;
  /** Where the secondary "go back" link points. */
  homeHref?: string;
  homeLabel?: string;
};

/** Fallback UI for route error boundaries (error.tsx files). */
export function ErrorFallback({ error, retry, homeHref = '/', homeLabel = 'Go home' }: Props) {
  useEffect(() => {
    // Next.js catches this before Sentry's global handlers can. Server errors
    // are also reported by onRequestError; the digest tag links the two.
    Sentry.captureException(error, { tags: error.digest ? { digest: error.digest } : undefined });
  }, [error]);

  return (
    <div role="alert" className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-2xl font-black tracking-tight text-ink">Something went wrong</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        This page hit an unexpected error. It&rsquo;s been reported, and trying again usually fixes it.
      </p>
      {error.digest ? <p className="micro-label mt-3 text-faint">Ref {error.digest}</p> : null}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Button onClick={() => retry()}>Try again</Button>
        <Link href={homeHref} className="text-sm font-bold text-muted transition hover:text-ink">
          {homeLabel}
        </Link>
      </div>
    </div>
  );
}
