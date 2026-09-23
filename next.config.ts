import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Pin the project root so Turbopack doesn't walk up to the home directory
  // (which has a stray package-lock.json) when inferring the workspace root.
  turbopack: {
    root: __dirname,
  },
};

// Uploads source maps so Sentry shows original TypeScript in stack traces.
// Needs SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT at build time (set in
// Vercel); without them the build still succeeds and simply skips the upload.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  // Send browser events through /monitoring on this domain so ad-blockers
  // don't drop them. Excluded from the proxy matcher in proxy.ts.
  tunnelRoute: "/monitoring",
  telemetry: false,
});
