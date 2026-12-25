import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // a test build can be made next to the running one: NEXT_DIST_DIR=.next-test
  distDir: process.env.NEXT_DIST_DIR || ".next",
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
