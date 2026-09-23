'use client';

import { ErrorFallback } from '@/components/ErrorFallback';

// Catches errors on marketing, auth, blog and onboarding pages.
export default function Error(props: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col bg-paper">
      <ErrorFallback {...props} />
    </main>
  );
}
