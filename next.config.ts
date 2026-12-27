import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The guide download reads these files at run time, so they must be deployed with it.
  outputFileTracingIncludes: { "/api/review/guides/*": ["./guides/*.md"] },
  experimental: {
    // Enables forbidden() for server-side role checks (src/lib/auth/viewer.ts).
    authInterrupts: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
