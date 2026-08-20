import { describe, expect, test } from "vitest";
import app from "../index";
import { isSentryInitialized } from "../server/sentry";
import { normalizeMetricsRoute } from "../server/metrics";

describe("observability, apm, and metrics", () => {
  test("sentry is not initialized without SENTRY_DSN", () => {
    // In test environment without SENTRY_DSN configured, Sentry must remain inactive
    expect(isSentryInitialized()).toBe(false);
  });

  test("normalizes dynamic routes for metric cardinality control", () => {
    expect(normalizeMetricsRoute("/api/tickets/550e8400-e29b-41d4-a716-446655440000")).toBe(
      "/api/tickets/:id",
    );
    expect(normalizeMetricsRoute("/api/tickets/123/comments/456")).toBe(
      "/api/tickets/:id/comments/:id",
    );
    expect(normalizeMetricsRoute("/api/tickets", "/api/tickets")).toBe("/api/tickets");
  });

  test("serves prometheus metrics with http, sse, and system metrics", async () => {
    // Make a test request to populate metrics
    await app.request("/healthz");

    const res = await app.request("/metrics");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");

    const text = await res.text();

    // Verify custom HTTP metrics
    expect(text).toContain("http_requests_total");
    expect(text).toContain("http_request_duration_seconds");

    // Verify active SSE gauge
    expect(text).toContain("sse_active_connections");

    // Verify process / memory metrics collected
    expect(
      text.includes("process_resident_memory_bytes") ||
        text.includes("nodejs_heap_size_total_bytes") ||
        text.includes("process_cpu_user_seconds_total"),
    ).toBe(true);
  });

  test("rejects unauthorized metrics access when METRICS_AUTH_TOKEN is configured", async () => {
    const { env } = await import("@c2i_forum/env/server");
    const originalToken = env.METRICS_AUTH_TOKEN;

    try {
      // SAFETY: Temporarily override METRICS_AUTH_TOKEN in test to verify authorization enforcement.
      (env as { METRICS_AUTH_TOKEN?: string }).METRICS_AUTH_TOKEN = "test-secret-token-12345";

      // Missing token
      const resNoAuth = await app.request("/metrics");
      expect(resNoAuth.status).toBe(401);
      // SAFETY: Test asserts exact error payload contract.
      const jsonNoAuth = (await resNoAuth.json()) as { error: { code: string } };
      expect(jsonNoAuth.error.code).toBe("UNAUTHORIZED");

      // Wrong token
      const resWrongAuth = await app.request("/metrics", {
        headers: { Authorization: "Bearer wrong-token" },
      });
      expect(resWrongAuth.status).toBe(401);

      // Correct token
      const resValidAuth = await app.request("/metrics", {
        headers: { Authorization: "Bearer test-secret-token-12345" },
      });
      expect(resValidAuth.status).toBe(200);
      expect(resValidAuth.headers.get("content-type")).toContain("text/plain");
    } finally {
      // SAFETY: Restore original METRICS_AUTH_TOKEN after test execution.
      (env as { METRICS_AUTH_TOKEN?: string }).METRICS_AUTH_TOKEN = originalToken;
    }
  });

  test("sentry tunnel endpoint validates incoming envelopes", async () => {
    // Empty envelope
    const emptyRes = await app.request("/api/sentry-tunnel", {
      method: "POST",
      body: "",
    });
    expect(emptyRes.status).toBe(400);

    // Missing DSN
    const noDsnRes = await app.request("/api/sentry-tunnel", {
      method: "POST",
      body: JSON.stringify({ sdk: { name: "sentry.javascript.react" } }),
    });
    expect(noDsnRes.status).toBe(400);

    // Untrusted host
    const invalidHostRes = await app.request("/api/sentry-tunnel", {
      method: "POST",
      body: JSON.stringify({ dsn: "https://key@evil.com/123" }),
    });
    expect(invalidHostRes.status).toBe(403);

    // Unapproved project ID
    const unapprovedProjectRes = await app.request("/api/sentry-tunnel", {
      method: "POST",
      body: JSON.stringify({ dsn: "https://key@o12345.ingest.de.sentry.io/9999999" }),
    });
    expect(unapprovedProjectRes.status).toBe(403);

    // Oversized payload
    const oversizedRes = await app.request("/api/sentry-tunnel", {
      method: "POST",
      headers: { "Content-Length": "20000000" },
      body: "x".repeat(10 * 1024 * 1024 + 50),
    });
    expect(oversizedRes.status).toBe(413);
  });
});
