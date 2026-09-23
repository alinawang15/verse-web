'use client';

import { ErrorFallback } from '@/components/ErrorFallback';

// Sits inside the (app) layout, so the sidebar and tab bar stay usable when a
// single page crashes.
export default function AppError(props: { error: Error & { digest?: string }; retry: () => void }) {
  return <ErrorFallback {...props} homeHref="/feed" homeLabel="Back to feed" />;
}
