// Shared Sentry options for the browser, Node and Edge runtimes. With no DSN
// (local dev, CI, preview builds without the env var) the SDK stays disabled
// and nothing is sent.
export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  // Sample 10% of transactions for performance data; errors are always sent.
  tracesSampleRate: 0.1,
  // Don't attach IP addresses, cookies or request bodies. The signed-in user's
  // id is set explicitly in AuthProvider.
  sendDefaultPii: false,
};
