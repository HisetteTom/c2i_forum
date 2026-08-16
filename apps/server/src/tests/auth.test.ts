import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { isJuniaEmail } from "@c2i_forum/auth/policy";
import { db, sql } from "./test-utils";
import {
  headers,
  origin,
  signUp,
  cookieFrom,
  type AuthResponse,
  type ForumSessionResponse,
} from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("authenticated forum entry", () => {
  test("applies exact Junia domain boundaries", () => {
    expect(isJuniaEmail("  User@JUNIA.COM ")).toBe(true);
    expect(isJuniaEmail("user@engineering.junia.com")).toBe(true);
    expect(isJuniaEmail("user@junia.com.evil.test")).toBe(false);
    expect(isJuniaEmail("user@notjunia.com")).toBe(false);
    expect(isJuniaEmail("@junia.com")).toBe(false);
    expect(isJuniaEmail("user@")).toBe(false);
    expect(isJuniaEmail("not-an-email")).toBe(false);
  });

  test("accepts Junia root and subdomain addresses with the student role", async () => {
    const rootResponse = await signUp("root-user@junia.com");
    const subdomainResponse = await signUp("subdomain-user@engineering.junia.com");
    // SAFETY: Auth signup endpoint returns AuthResponse schema.
    const rootBody = (await rootResponse.json()) as AuthResponse;
    // SAFETY: Auth signup endpoint returns AuthResponse schema.
    const subdomainBody = (await subdomainResponse.json()) as AuthResponse;

    expect(rootResponse.status).toBe(200);
    expect(subdomainResponse.status).toBe(200);
    expect(rootBody.user.role).toBe("STUDENT");
    expect(subdomainBody.user.role).toBe("STUDENT");
  });

  test("rejects lookalike domains and accepts the eight-character password boundary", async () => {
    const lookalikeResponse = await signUp("student@notjunia.com");
    const shortPasswordResponse = await signUp("student@junia.com", "short");
    const boundaryResponse = await signUp("boundary@junia.com", "12345678");
    // SAFETY: Auth signup endpoint returns AuthResponse schema.
    const boundaryBody = (await boundaryResponse.json()) as AuthResponse;

    expect(lookalikeResponse.status).toBe(400);
    expect(shortPasswordResponse.status).toBe(400);
    expect(boundaryResponse.status).toBe(200);
    expect(boundaryBody.user.role).toBe("STUDENT");
    expect(await lookalikeResponse.text()).not.toContain("stack");
  });
  test("rejects sign-in for a non-Junia identity even if an account exists", async () => {
    await signUp("existing@junia.com");
    await db.execute(
      sql`UPDATE "user" SET "email" = 'existing@notjunia.com' WHERE "email" = 'existing@junia.com'`,
    );

    const signInResponse = await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: "existing@notjunia.com",
        password: "correct-horse",
      }),
    });

    expect(signInResponse.status).toBe(400);
  });

  test("returns the permitted session profile and role", async () => {
    const signUpResponse = await signUp("session-user@junia.com");
    const cookie = cookieFrom(signUpResponse);
    const sessionResponse = await app.request("/api/auth/get-session", {
      headers: { origin, cookie },
    });
    const forumSessionResponse = await app.request("/api/forum/session", {
      headers: { origin, cookie },
    });
    // SAFETY: Better-Auth get-session returns AuthResponse.
    const session = (await sessionResponse.json()) as AuthResponse;
    // SAFETY: Forum session endpoint returns ForumSessionResponse.
    const forumSession = (await forumSessionResponse.json()) as ForumSessionResponse;

    expect(sessionResponse.status).toBe(200);
    expect(session.user.role).toBe("STUDENT");
    expect(forumSessionResponse.status).toBe(200);
    expect(forumSession.user).toMatchObject({
      name: "Test Student",
      email: "session-user@junia.com",
      role: "STUDENT",
    });
    expect(forumSession.user).not.toHaveProperty("password");
  });

  test("rejects a session whose User record no longer exists", async () => {
    const signUpResponse = await signUp("deleted-session-user@junia.com");
    const cookie = cookieFrom(signUpResponse);
    await db.execute(sql`DELETE FROM "user" WHERE email = 'deleted-session-user@junia.com'`);
    const response = await app.request("/api/forum/session", {
      headers: { origin, cookie },
    });
    expect(response.status).toBe(401);
  });

  test("signs out and rejects protected requests without a session", async () => {
    const signUpResponse = await signUp("signout-user@junia.com");
    const cookie = cookieFrom(signUpResponse);
    const signOutResponse = await app.request("/api/auth/sign-out", {
      method: "POST",
      headers: { origin, cookie },
    });
    const protectedResponse = await app.request("/api/forum/session", {
      headers: { origin },
    });
    const unauthorized = await protectedResponse.json();

    expect(signOutResponse.status).toBe(200);
    expect(protectedResponse.status).toBe(401);
    expect(unauthorized).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: "Authentication required",
      },
    });
  });
});
