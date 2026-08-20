import { describe, expect, test } from "vitest";
import {
  isSentryInitialized,
  initSentry,
  captureException,
  setUser,
  reactErrorHandler,
  ErrorBoundary,
  instrumentRouter,
} from "@/lib/sentry";

describe("web sentry observability", () => {
  test("sentry is not initialized without VITE_SENTRY_DSN or in test environment", () => {
    expect(isSentryInitialized()).toBe(false);
    expect(initSentry()).toBe(false);
  });

  test("safe helpers execute gracefully when Sentry is uninitialized", () => {
    expect(() => captureException(new Error("test error"))).not.toThrow();
    expect(() => setUser({ id: "user-1", email: "test@example.com" })).not.toThrow();
    expect(() => instrumentRouter()).not.toThrow();
  });

  test("exports React error boundary and reactErrorHandler", () => {
    expect(reactErrorHandler).toBeDefined();
    expect(ErrorBoundary).toBeDefined();
  });
});
