'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

// Last-resort boundary for errors in the root layout itself (e.g. Providers).
// It replaces the whole document, so it can't rely on globals.css or fonts.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error, { tags: error.digest ? { digest: error.digest } : undefined });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f6f6f4',
          color: '#0d0d0d',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          padding: 16,
          textAlign: 'center',
        }}
      >
        <title>Something went wrong · Verse</title>
        <div role="alert" style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 24, fontWeight: 900, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: '#6b6b68', fontSize: 14, lineHeight: 1.6 }}>
            Verse hit an unexpected error. It&rsquo;s been reported, and reloading usually fixes it.
          </p>
          <button
            onClick={() => retry()}
            style={{
              marginTop: 8,
              padding: '12px 24px',
              borderRadius: 999,
              border: '2px solid #6b8f15',
              background: '#c6f73a',
              color: '#0d0d0d',
              fontSize: 15,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
