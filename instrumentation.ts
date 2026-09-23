import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from '@/lib/sentry-options';

// Runs once per server instance, in both the Node and Edge runtimes (proxy.ts
// runs on Edge); @sentry/nextjs resolves to the right SDK for each.
export function register() {
  Sentry.init(sentryOptions);
}

// Reports errors thrown while rendering Server Components, route handlers
// (e.g. /auth/callback, /api/img) and the proxy.
export const onRequestError = Sentry.captureRequestError;
