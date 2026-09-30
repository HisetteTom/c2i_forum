import { describe, expect, test } from "vitest";
import app from "../index";
import {
  isTelemetryInitialized,
  normalizeMetricsRoute,
  captureException,
  setUser,
} from "../server/telemetry";

describe("observability, apm, and telemetry", () => {
  test("telemetry is not initialized without TRACEWAY_URL in test environment", () => {
    expect(isTelemetryInitialized()).toBe(false);
  });

  test("telemetry safe helpers execute gracefully when uninitialized", () => {
    expect(() => captureException(new Error("test error"))).not.toThrow();
    expect(() =>
      setUser({ id: "user-1", email: "test@example.com", role: "STUDENT" }),
    ).not.toThrow();
    expect(() => setUser(null)).not.toThrow();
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

  test("serves metrics with http, sse, and system metrics", async () => {
    await app.request("/healthz");

    const res = await app.request("/metrics");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");

    const text = await res.text();

    expect(text).toContain("c2i_forum_active_users");
    expect(text).toContain("sse_active_connections");
    expect(text).toContain("http_requests_total");
    expect(text).toContain("process_resident_memory_bytes");
    expect(text).toContain("nodejs_heap_size_total_bytes");
  });

  test("rejects unauthorized metrics access when METRICS_AUTH_TOKEN is configured", async () => {
    const { env } = await import("@c2i_forum/env/server");
    const originalToken = env.METRICS_AUTH_TOKEN;

    try {
      (env as { METRICS_AUTH_TOKEN?: string }).METRICS_AUTH_TOKEN = "test-secret-token-12345";

      // Missing token
      const resNoAuth = await app.request("/metrics");
      expect(resNoAuth.status).toBe(401);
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
      (env as { METRICS_AUTH_TOKEN?: string }).METRICS_AUTH_TOKEN = originalToken;
    }
  });
});
