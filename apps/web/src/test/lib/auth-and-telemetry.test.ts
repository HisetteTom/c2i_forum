import { describe, expect, it } from "vitest";
import { authClient, clearSessionQuery, sessionQueryOptions } from "../../lib/auth-client";
import { getTelemetrySnapshot, logTelemetry, subscribeTelemetry } from "../../lib/telemetry";

describe("Web auth client and telemetry unit tests", () => {
  it("exports auth client and session query options", () => {
    expect(authClient).toBeDefined();
    expect(sessionQueryOptions.queryKey).toEqual(["auth-session"]);
    expect(sessionQueryOptions.staleTime).toBe(30_000);
    expect(() => clearSessionQuery()).not.toThrow();
  });

  it("updates and broadcasts telemetry state changes", () => {
    const initial = getTelemetrySnapshot();
    expect(initial.isOnline).toBe(true);

    let notified = false;
    const unsubscribe = subscribeTelemetry(() => {
      notified = true;
    });

    logTelemetry("SYSTEM_CHECK_TEST");
    expect(notified).toBe(true);

    const updated = getTelemetrySnapshot();
    expect(updated.logs.some((l) => l.text.includes("SYSTEM_CHECK_TEST"))).toBe(true);

    unsubscribe();
  });
});
