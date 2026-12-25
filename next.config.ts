import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // a test build can be made next to the running one: NEXT_DIST_DIR=.next-test
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // "standalone" makes a small self-contained server for the container image
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Hosted: the browser calls /api/v1 on this site and it is passed on to the
  // gateway over the private network, so only the web app is public.
  rewrites: async () => (process.env.API_INTERNAL_URL ? [{ source: "/api/v1/:path*", destination: `${process.env.API_INTERNAL_URL}/api/v1/:path*` }] : []),
  // reading a drawing or a set of photos can take minutes
  experimental: { proxyTimeout: 210_000 },
  cacheComponents: true,
  // Keep the dev badge clear of the sidebar's Collapse button.
  devIndicators: { position: "bottom-right" },
  partialPrefetching: true,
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
