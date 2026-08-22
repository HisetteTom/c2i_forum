import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("category administration", () => {
  test("enforces role permissions on categories", async () => {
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

    // SAFETY: Categories list endpoint returns { categories: unknown[] }.
    const emptyCategories = (await emptyResponse.json()) as { categories: unknown[] };
    // SAFETY: Forbidden response returns error object with error code string.
    const forbidden = (await forbiddenResponse.json()) as { error: { code: string } };

    expect(emptyResponse.status).toBe(200);
    expect(emptyResponse.headers.get("cache-control")).toBe(
      "public, max-age=60, stale-while-revalidate=300",
    );
    expect(archivedForbiddenResponse.status).toBe(403);
    expect(archiveForbiddenResponse.status).toBe(403);
    expect(emptyCategories.categories).toEqual([]);
    expect(forbiddenResponse.status).toBe(403);
    expect(forbidden.error.code).toBe("FORBIDDEN");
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
    // SAFETY: Category creation endpoint returns { category: { slug: string; icon: string } }.
    const body = (await response.json()) as { category: { slug: string; icon: string } };
    expect(body.category).toMatchObject({ slug: "help-desk", icon: "folders" });
  });

  test("rejects malformed category requests and missing categories", async () => {
    const adminCookie = cookieFrom(await signUp("category-errors@junia.com"));
    await db.execute(
      sql`UPDATE "user" SET role = 'ADMIN' WHERE email = 'category-errors@junia.com'`,
    );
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
        await request("/api/forum/categories", {
          method: "POST",
          body: JSON.stringify({ name: "Category", slug: "category", icon: "bad icon!" }),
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
    await db.execute(sql`UPDATE "user" SET role = 'ADMIN' WHERE email = 'admin@junia.com'`);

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
        icon: "wifi-high",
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
      body: JSON.stringify({ name: "Connectivity", icon: "database" }),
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
    // SAFETY: Category creation response contains category object.
    const created = (await createResponse.json()) as { category: { slug: string; icon: string } };
    // SAFETY: Invalid slug error response contains error code.
    const invalidSlug = (await invalidSlugResponse.json()) as { error: { code: string } };
    // SAFETY: Duplicate error response contains error code.
    const duplicate = (await duplicateResponse.json()) as { error: { code: string } };
    // SAFETY: Renamed category response contains category object.
    const renamed = (await renameResponse.json()) as {
      category: { name: string; slug: string; icon: string };
    };
    // SAFETY: Archive category response contains category object.
    const archived = (await archiveResponse.json()) as { category: { isActive: boolean } };
    // SAFETY: Active categories response contains categories array.
    const active = (await activeResponse.json()) as { categories: Array<{ slug: string }> };
    // SAFETY: All categories response contains categories array with full schema.
    const all = (await allResponse.json()) as {
      categories: Array<{ name: string; slug: string; icon: string; isActive: boolean }>;
    };

    expect(createResponse.status).toBe(201);
    expect(created.category).toMatchObject({ slug: "network-access", icon: "wifi-high" });
    expect(duplicateResponse.status).toBe(409);
    expect(invalidSlugResponse.status).toBe(400);
    expect(invalidSlug.error.code).toBe("INVALID_SLUG");
    expect(duplicate.error.code).toBe("DUPLICATE_SLUG");
    expect(renameResponse.status).toBe(200);
    expect(renamed.category).toMatchObject({
      name: "Connectivity",
      slug: "network-access",
      icon: "database",
    });
    expect(archiveResponse.status).toBe(200);
    expect(archived.category.isActive).toBe(false);
    expect(active.categories).toEqual([]);
    expect(all.categories).toEqual([
      expect.objectContaining({
        name: "Connectivity",
        slug: "network-access",
        icon: "database",
        isActive: false,
      }),
    ]);
    expect(deleteResponse.status).toBe(404);
  });
});
