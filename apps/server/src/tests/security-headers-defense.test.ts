import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { cookieFrom, headers, resetDatabase, signUp } from "./test-utils";
import { createCategory, createStaffCookie } from "./ticket-fixtures";
import { resetAbuseProtection } from "../server/abuse-protection";

beforeEach(async () => {
  await resetDatabase();
  resetAbuseProtection();
});

describe("Enterprise security headers and API defense", () => {
  test("mounts global security headers on HTTP responses", async () => {
    const res = await app.request("/healthz");
    expect(res.status).toBe(200);

    // Strict Transport Security (2-year preload)
    expect(res.headers.get("strict-transport-security")).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );

    // Frame denial
    expect(res.headers.get("x-frame-options")).toBe("DENY");

    // MIME sniffing block
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");

    // Referrer policy
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");

    // Permissions policy
    expect(res.headers.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=(), payment=()",
    );

    // Content Security Policy
    const csp = res.headers.get("content-security-policy");
    expect(csp).toBeDefined();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  test("swagger UI at /ui contains cryptographic SRI attributes", async () => {
    const res = await app.request("/ui");
    expect(res.status).toBe(200);
    const html = await res.text();

    // Verify SRI integrity hashes and crossorigin attributes on Swagger UI assets
    expect(html).toContain(
      'integrity="sha384-fgyWYkUAamzuI8mJFu/xpRP0JWCJRwkwUwsYDoOYVHUJ8NQE5cENn8ib3ppwFFSX"',
    );
    expect(html).toContain(
      'integrity="sha384-Dt83RhU85ZmX7werw9uTFCzmauXUoSyx3pdzTQMABtsnFmooJy4Vz9/ACh7n5m1A"',
    );
    expect(html).toContain('crossorigin="anonymous"');
  });

  test("returns requestId correlation identifier on error envelopes and preserves client requestId", async () => {
    // 404 Route Not Found
    const notFoundRes = await app.request("/api/non-existent-route", {
      headers: { ...headers, "x-request-id": "client-trace-12345" },
    });
    expect(notFoundRes.status).toBe(404);
    const notFoundJson = (await notFoundRes.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(notFoundJson.error.code).toBe("ROUTE_NOT_FOUND");
    expect(notFoundJson.error.requestId).toBe("client-trace-12345");
    expect(notFoundRes.headers.get("x-request-id")).toBe("client-trace-12345");

    // 401 Unauthorized without session
    const unauthRes = await app.request("/api/tickets");
    expect(unauthRes.status).toBe(401);
    const unauthJson = (await unauthRes.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(unauthJson.error.code).toBe("UNAUTHORIZED");
    expect(unauthJson.error.requestId).toEqual(expect.any(String));
    expect(unauthJson.error.requestId.length).toBeGreaterThan(0);
  });

  test("enforces sliding-window rate limit on full-text ticket search (30 req/min)", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "search-testing");
    const studentCookie = cookieFrom(await signUp("search-limiter@junia.com"));

    // Fire 30 allowed search requests
    for (let i = 0; i < 30; i++) {
      const res = await app.request("/api/tickets?search=network", {
        headers: { ...headers, cookie: studentCookie },
      });
      expect(res.status).toBe(200);
    }

    // 31st search request must be rejected with 429
    const blockedRes = await app.request("/api/tickets?search=network", {
      headers: { ...headers, cookie: studentCookie },
    });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("retry-after")).toBeDefined();
    const blockedJson = (await blockedRes.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(blockedJson.error.code).toBe("RATE_LIMITED");
    expect(blockedJson.error.requestId).toBeDefined();

    // Plain ticket list query without search is NOT blocked by search rate limit
    const feedRes = await app.request("/api/tickets", {
      headers: { ...headers, cookie: studentCookie },
    });
    expect(feedRes.status).toBe(200);
  });
});
