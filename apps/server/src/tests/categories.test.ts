import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("category administration", () => {
  test("rejects invalid bootstrap authorization and requests", async () => {
    const token = process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "";
    const invalidToken = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers,
      body: JSON.stringify({ email: "missing@junia.com" }),
    });
    const invalidBody = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: { ...headers, "x-bootstrap-token": token },
      body: "{",
    });
    const invalidEmail = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: { ...headers, "x-bootstrap-token": token },
      body: JSON.stringify({ email: "outside@example.com" }),
    });
    const unknownUser = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: { ...headers, "x-bootstrap-token": token },
      body: JSON.stringify({ email: "missing@junia.com" }),
    });

    expect(invalidToken.status).toBe(401);
    expect(invalidBody.status).toBe(400);
    expect(invalidEmail.status).toBe(400);
    expect(unknownUser.status).toBe(404);
  });

  test("bootstraps exactly one first Admin without elevating registration", async () => {
    const studentResponse = await signUp("student@junia.com");
    const studentCookie = cookieFrom(studentResponse);
    const emptyResponse = await app.request("/api/forum/categories", {
      headers: { origin, cookie: studentCookie },
    });
    const archivedForbiddenResponse = await app.request(
      "/api/forum/categories?includeArchived=true",
      { headers: { origin, cookie: studentCookie } },
    );
    const archiveForbiddenResponse = await app.request("/api/forum/categories/missing/archive", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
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
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "operator@junia.com" }),
    });
    const secondBootstrapResponse = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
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
    expect(archivedForbiddenResponse.status).toBe(403);
    expect(archiveForbiddenResponse.status).toBe(403);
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
      "x-bootstrap-token":
        process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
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
    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'technician@junia.com'`,
    );
    const technicianCookie = cookieFrom(
      await app.request("/api/auth/sign-in/email", {
        method: "POST",
        headers,
        body: JSON.stringify({ email: "technician@junia.com", password: "correct-horse" }),
      }),
    );

    const response = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ name: "Help Desk", slug: "help-desk" }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as { category: { slug: string } };
    expect(body.category.slug).toBe("help-desk");
  });

  test("rejects malformed category requests and missing categories", async () => {
    const adminCookie = cookieFrom(await signUp("category-errors@junia.com"));
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "category-errors@junia.com" }),
    });
    const request = (url: string, init: RequestInit = {}) =>
      app.request(url, { ...init, headers: { ...headers, cookie: adminCookie, ...init.headers } });

    expect((await request("/api/forum/categories", { method: "POST", body: "{" })).status).toBe(
      400,
    );
    expect(
      (
        await request("/api/forum/categories", {
          method: "POST",
          body: JSON.stringify({ name: "", slug: "bad" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("/api/forum/categories", {
          method: "POST",
          body: JSON.stringify({ name: "Category", slug: "BAD" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("/api/forum/categories/missing", {
          method: "PATCH",
          body: JSON.stringify({ name: "Renamed" }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await request("/api/forum/categories/missing", {
          method: "PATCH",
          body: "{",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("/api/forum/categories/bad_slug", {
          method: "PATCH",
          body: JSON.stringify({ name: "Renamed" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await request("/api/forum/categories/missing/archive", {
          method: "POST",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await request("/api/forum/categories/bad_slug/archive", {
          method: "POST",
        })
      ).status,
    ).toBe(400);
  });

  test("keeps slugs stable and archives categories instead of deleting them", async () => {
    const adminCookie = cookieFrom(await signUp("admin@junia.com"));
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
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
