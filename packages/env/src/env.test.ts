import { describe, expect, it } from "bun:test";
import { env as serverEnv } from "./server";

describe("Environment package unit tests", () => {
  it("loads and exposes server environment variables", () => {
    expect(serverEnv.DATABASE_URL).toBeDefined();
    expect(serverEnv.DATABASE_URL.length).toBeGreaterThan(0);
    expect(serverEnv.BETTER_AUTH_SECRET).toBeDefined();
    expect(serverEnv.NODE_ENV).toBeDefined();
  });
});
