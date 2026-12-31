import type { NextConfig } from "next";

// The public page on an address of its own, the software on the other. Both are
// served by this same app; without these two settings they share one address.
const site = process.env.SITE_HOST; // e.g. localhost:3001
const app = process.env.NEXT_PUBLIC_APP_URL; // e.g. http://localhost:3000
const onSite = { type: "header" as const, key: "host", value: site ?? "" };
const apart =
  site && app
    ? [
        { source: "/", missing: [onSite], destination: "/dashboard", permanent: false },
        { source: "/:page(dashboard|login|planner|design|concepts|fronts|trends|projects|sites|customer|documents|sign|visits|visit|marketing|rates|norms|settings|report|help|support)/:rest*", has: [onSite], destination: `${app}/:page/:rest*`, permanent: false },
      ]
    : [];

const nextConfig: NextConfig = {
  // a test build can be made next to the running one: NEXT_DIST_DIR=.next-test
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // "standalone" makes a small self-contained server for the container image
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Hosted: the browser calls /api/v1 on this site and it is passed on to the
  // gateway over the private network, so only the web app is public.
  rewrites: async () => (process.env.API_INTERNAL_URL ? [{ source: "/api/v1/:path*", destination: `${process.env.API_INTERNAL_URL}/api/v1/:path*` }] : []),
  // the public page used to live here
  redirects: async () => [{ source: "/welcome", destination: "/", permanent: false }, ...apart],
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
