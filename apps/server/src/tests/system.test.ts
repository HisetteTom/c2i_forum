import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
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
});
