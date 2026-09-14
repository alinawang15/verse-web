import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the project root so Turbopack doesn't walk up to the home directory
  // (which has a stray package-lock.json) when inferring the workspace root.
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
