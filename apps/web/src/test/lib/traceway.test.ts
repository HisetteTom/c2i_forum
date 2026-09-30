import { describe, expect, test } from "vitest";
import {
  isTelemetryInitialized,
  captureException,
  setUser,
  reactErrorHandler,
  ErrorBoundary,
  TelemetryProvider,
} from "@/lib/traceway";

describe("web telemetry and observability", () => {
  test("telemetry is not initialized without VITE_TRACEWAY_CONNECTION_STRING or in test environment", () => {
    expect(isTelemetryInitialized()).toBe(false);
  });

  test("safe helpers execute gracefully when telemetry is uninitialized", () => {
    expect(() => captureException(new Error("test error"))).not.toThrow();
    expect(() =>
      setUser({ id: "user-1", email: "test@example.com", role: "STUDENT" }),
    ).not.toThrow();
    expect(() => setUser(null)).not.toThrow();
  });

  test("exports React error boundary, TelemetryProvider, and reactErrorHandler", () => {
    expect(reactErrorHandler).toBeDefined();
    expect(ErrorBoundary).toBeDefined();
    expect(TelemetryProvider).toBeDefined();
  });
});
