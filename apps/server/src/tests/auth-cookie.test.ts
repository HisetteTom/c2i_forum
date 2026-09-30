import { describe, expect, test, beforeEach } from "vitest";
import { resetDatabase, signUp } from "./test-utils";

describe("BetterAuth HttpOnly, SameSite, and Secure cookie enforcement", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  test("sign-up response sets HttpOnly, SameSite=Lax, and Secure attributes on cookies", async () => {
    const response = await signUp("cookie-security-test@junia.com");
    expect(response.status).toBe(200);

    const setCookieHeaders = response.headers.getSetCookie?.() ?? [
      response.headers.get("set-cookie") ?? "",
    ];
    expect(setCookieHeaders.length).toBeGreaterThan(0);

    const sessionCookie = setCookieHeaders.find((c) => c.includes("better-auth.session_token="));
    expect(sessionCookie).toBeDefined();

    const cookieLower = sessionCookie!.toLowerCase();
    expect(cookieLower).toContain("httponly");
    expect(cookieLower).toContain("samesite=lax");
    expect(cookieLower).toContain("secure");
  });
});
