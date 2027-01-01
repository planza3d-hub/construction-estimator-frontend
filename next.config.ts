import type { NextConfig } from "next";

// One public origin for the website, workspace and browser API.
const gateway = (process.env.API_INTERNAL_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // a test build can be made next to the running one: NEXT_DIST_DIR=.next-test
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // "standalone" makes a small self-contained server for the container image
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  rewrites: async () => [{ source: "/api/v1/:path*", destination: `${gateway}/api/v1/:path*` }],
  // the public page used to live here
  redirects: async () => [{ source: "/welcome", destination: "/", permanent: false }],
  // pictures never change under the same name: browsers may keep them
  headers: async () => [{ source: "/welcome/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] }],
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
