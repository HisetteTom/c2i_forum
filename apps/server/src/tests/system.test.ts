import { beforeEach, describe, expect, test } from "vitest";
import { pool } from "@c2i_forum/db";
import app, { isServerShuttingDown } from "../index";
import {
  closeAllNotificationStreams,
  getActiveNotificationStreamsCount,
} from "../server/routes/notifications";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("service endpoints", () => {
  test("serves liveness and cached readiness checks", async () => {
    await expect(app.request("/")).resolves.toHaveProperty("status", 200);
    await expect(app.request("/healthz")).resolves.toHaveProperty("status", 200);
    await expect(app.request("/readyz")).resolves.toHaveProperty("status", 200);
    const cached = await app.request("/readyz");
    expect(cached.status).toBe(200);
    await expect(cached.json()).resolves.toEqual({ status: "ready" });
  });

  test("database pool is configured with hardened production limits", () => {
    expect(pool.options.max).toBe(30);
    expect(pool.options.idleTimeoutMillis).toBe(30000);
    expect(pool.options.connectionTimeoutMillis).toBe(5000);
  });

  test("closes active notification streams cleanly", () => {
    expect(getActiveNotificationStreamsCount()).toBe(0);
    closeAllNotificationStreams();
    expect(getActiveNotificationStreamsCount()).toBe(0);
  });

  test("graceful shutdown primitives and signal listeners are registered", () => {
    expect(isServerShuttingDown()).toBe(false);
    expect(process.listenerCount("SIGINT")).toBeGreaterThan(0);
    expect(process.listenerCount("SIGTERM")).toBeGreaterThan(0);
  });
});
