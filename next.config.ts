import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Nobody can put this site inside another page, and browsers do not guess file types or use devices the site does not need.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=(), usb=()" },
        ],
      },
      // The address of a Live Coach page, or of a page that stops notifications, is its private key: never pass it on, keep it or list it.
      ...["/coach/:path*", "/notifications/:path*"].map((source) => ({
        source,
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      })),
    ];
  },
  // The guide download reads these files at run time, so they must be deployed with it.
  // The lesson editor reads the open dictionary the same way.
  outputFileTracingIncludes: { "/api/review/guides/*": ["./guides/*.md"], "/study/review/lessons/edit/*/*": ["./node_modules/@treehousecreations/oewn-data/data/*"] },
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
