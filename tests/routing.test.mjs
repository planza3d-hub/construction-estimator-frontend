import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";

// Next installs this global in its server runtime. Node's standalone test runner doesn't.
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const { default: routing } = await import("next/experimental/testing/server.js");

for (const [origin, gateway] of [
  ["http://localhost:3030", "http://127.0.0.1:8083"],
  ["https://planza3d.com", "http://gateway.railway.internal:8080"],
]) {
  test(`Public and protected routes share ${origin}`, async (t) => {
    // Stale split-site settings must never send sign-ins to the old host.
    const previous = process.env;
    t.after(() => { process.env = previous; });
    process.env = {
      ...previous,
      SITE_HOST: "localhost:3001",
      NEXT_PUBLIC_APP_URL: "https://app.example.com",
      API_INTERNAL_URL: gateway + "/",
    };
    const { default: nextConfig } = await import(`../next.config.ts?origin=${encodeURIComponent(origin)}`);
    const request = path => routing.unstable_getResponseFromNextConfig({
      nextConfig, url: origin + path, headers: { host: new URL(origin).host },
    });

    for (const path of ["/", "/login", "/dashboard", "/showcase", "/planner", "/projects?new=1"]) {
      const response = await request(path);
      assert.equal(response.status, 200, path);
      assert.equal(routing.getRewrittenUrl(response), null, path);
    }

    assert.equal(routing.getRedirectUrl(await request("/welcome")), origin + "/");
    const auth = await request("/api/v1/auth/login");
    assert.equal(auth.headers.get("location"), null);
    assert.equal(new URL(routing.getRewrittenUrl(auth)).pathname, "/api/v1/auth/login");
    // Next's test simulator omits the port for external rewrites. Verify the full destination too.
    const [api] = await nextConfig.rewrites();
    assert.equal(api.destination, gateway + "/api/v1/:path*");
  });
}
