import { beforeEach, describe, expect, test } from "bun:test";
import { db } from "@c2i_forum/db";
import { sql } from "drizzle-orm";

import app from "./index";

const origin = "http://localhost:3001";
const headers = {
  "content-type": "application/json",
  origin,
};

type AuthResponse = {
  user: {
    role: string;
    name?: string;
    email?: string;
    [key: string]: unknown;
  };
};

type ForumSessionResponse = AuthResponse & {
  session: {
    expiresAt: string;
  };
};

async function signUp(email: string, password = "correct-horse") {
  return app.request("/api/auth/sign-up/email", {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Test Student",
      email,
      password,
    }),
  });
}

function cookieFrom(response: Response): string {
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
}

beforeEach(async () => {
  await db.execute(
    sql.raw('TRUNCATE TABLE "category", "session", "account", "user", "verification" CASCADE'),
  );
});

describe("authenticated forum entry", () => {
  test("accepts Junia root and subdomain addresses with the student role", async () => {
    const rootResponse = await signUp("root-user@junia.com");
    const subdomainResponse = await signUp("subdomain-user@engineering.junia.com");
    const rootBody = (await rootResponse.json()) as AuthResponse;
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
    const session = (await sessionResponse.json()) as AuthResponse;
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

describe("category administration", () => {
  test("bootstraps exactly one first Admin without elevating registration", async () => {
    const studentResponse = await signUp("student@junia.com");
    const studentCookie = cookieFrom(studentResponse);
    const emptyResponse = await app.request("/api/forum/categories", {
      headers: { origin, cookie: studentCookie },
    });
    const forbiddenResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ name: "Networking", slug: "networking" }),
    });
    const operatorCookie = cookieFrom(await signUp("operator@junia.com"));
    const bootstrapResponse = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token": process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "operator@junia.com" }),
    });
    const secondBootstrapResponse = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token": process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "student@junia.com" }),
    });
    const emptyCategories = (await emptyResponse.json()) as { categories: unknown[] };
    const forbidden = (await forbiddenResponse.json()) as { error: { code: string } };
    const bootstrap = (await bootstrapResponse.json()) as {
      admin: { email: string; role: string };
    };
    const secondBootstrap = (await secondBootstrapResponse.json()) as {
      error: { code: string };
    };

    expect(emptyResponse.status).toBe(200);
    expect(emptyCategories.categories).toEqual([]);
    expect(forbiddenResponse.status).toBe(403);
    expect(forbidden.error.code).toBe("FORBIDDEN");
    expect(bootstrapResponse.status).toBe(200);
    expect(bootstrap.admin).toMatchObject({ email: "operator@junia.com", role: "ADMIN" });
    expect(secondBootstrapResponse.status).toBe(409);
    expect(secondBootstrap.error.code).toBe("ADMIN_ALREADY_BOOTSTRAPPED");
    expect(operatorCookie).toContain("better-auth");
  });

  test("serializes concurrent first-Admin bootstrap requests", async () => {
    await Promise.all([signUp("bootstrap-one@junia.com"), signUp("bootstrap-two@junia.com")]);
    const bootstrapHeaders = {
      ...headers,
      "x-bootstrap-token": process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
    };
    const request = (email: string) =>
      app.request("/api/bootstrap/admin", {
        method: "POST",
        headers: bootstrapHeaders,
        body: JSON.stringify({ email }),
      });

    const responses = await Promise.all([
      request("bootstrap-one@junia.com"),
      request("bootstrap-two@junia.com"),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  });

  test("allows a Technician to manage the active taxonomy", async () => {
    await signUp("technician@junia.com");
    await db.execute(sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'technician@junia.com'`);
    const technicianCookie = cookieFrom(await app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers,
      body: JSON.stringify({ email: "technician@junia.com", password: "correct-horse" }),
    }));

    const response = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ name: "Help Desk", slug: "help-desk" }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as { category: { slug: string } };
    expect(body.category.slug).toBe("help-desk");
  });

  test("keeps slugs stable and archives categories instead of deleting them", async () => {
    const adminCookie = cookieFrom(await signUp("admin@junia.com"));
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token": process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "admin@junia.com" }),
    });

    const invalidSlugResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ name: "Invalid", slug: "Network_Access" }),
    });
    const createResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({
        name: "Network Access",
        slug: "network-access",
        description: "Campus connectivity",
      }),
    });
    const duplicateResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ name: "Duplicate", slug: "network-access" }),
    });
    const renameResponse = await app.request("/api/forum/categories/network-access", {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ name: "Connectivity" }),
    });
    const archiveResponse = await app.request("/api/forum/categories/network-access/archive", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
    });
    const activeResponse = await app.request("/api/forum/categories", {
      headers: { origin, cookie: adminCookie },
    });
    const allResponse = await app.request("/api/forum/categories?includeArchived=true", {
      headers: { origin, cookie: adminCookie },
    });
    const deleteResponse = await app.request("/api/forum/categories/network-access", {
      method: "DELETE",
      headers: { origin, cookie: adminCookie },
    });
    const created = (await createResponse.json()) as { category: { slug: string } };
    const invalidSlug = (await invalidSlugResponse.json()) as { error: { code: string } };
    const duplicate = (await duplicateResponse.json()) as { error: { code: string } };
    const renamed = (await renameResponse.json()) as { category: { name: string; slug: string } };
    const archived = (await archiveResponse.json()) as { category: { isActive: boolean } };
    const active = (await activeResponse.json()) as { categories: Array<{ slug: string }> };
    const all = (await allResponse.json()) as {
      categories: Array<{ name: string; slug: string; isActive: boolean }>;
    };

    expect(createResponse.status).toBe(201);
    expect(created.category.slug).toBe("network-access");
    expect(duplicateResponse.status).toBe(409);
    expect(invalidSlugResponse.status).toBe(400);
    expect(invalidSlug.error.code).toBe("INVALID_SLUG");
    expect(duplicate.error.code).toBe("DUPLICATE_SLUG");
    expect(renameResponse.status).toBe(200);
    expect(renamed.category).toMatchObject({ name: "Connectivity", slug: "network-access" });
    expect(archiveResponse.status).toBe(200);
    expect(archived.category.isActive).toBe(false);
    expect(active.categories).toEqual([]);
    expect(all.categories).toEqual([
      expect.objectContaining({
        name: "Connectivity",
        slug: "network-access",
        isActive: false,
      }),
    ]);
    expect(deleteResponse.status).toBe(404);
  });
});
