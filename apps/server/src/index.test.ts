import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@c2i_forum/db";
import { sql } from "drizzle-orm";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { getImageStorage, setImageStorageForTests } from "./images";
import sharp from "sharp";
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
  setImageStorageForTests();
  await db.execute(
    sql.raw(
      'TRUNCATE TABLE "moderation_audit", "report", "image", "comment", "ticket", "category", "session", "account", "user", "verification" CASCADE',
    ),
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
describe("ticket discovery", () => {
  async function createStaffCookie() {
    const signUpResponse = await signUp("ticket-admin@junia.com");
    const cookie = cookieFrom(signUpResponse);
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "ticket-admin@junia.com" }),
    });
    return cookie;
  }

  async function createCategory(cookie: string, slug: string) {
    const response = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie },
      body: JSON.stringify({ name: slug.toUpperCase(), slug }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { category: { id: string } };
    return body.category.id;
  }

  async function createUser(email: string, role = "STUDENT") {
    await signUp(email);
    await db.execute(sql`UPDATE "user" SET role = ${role} WHERE email = ${email}`);
    const rows = await db.execute<{ id: string }>(
      sql`SELECT id FROM "user" WHERE email = ${email}`,
    );
    return rows.rows[0]?.id;
  }

  test("requires authentication for ticket listing and detail", async () => {
    const listResponse = await app.request("/api/tickets");
    const detailResponse = await app.request("/api/tickets/00000000-0000-0000-0000-000000000000");

    expect(listResponse.status).toBe(401);
    expect(detailResponse.status).toBe(401);
  });

  test("creates a bounded OPEN Ticket in an active Category", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("creator@junia.com"));
    const response = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Library access point outage",
        body: "The access point drops every five minutes.",
        categorySlug: "networking",
      }),
    });
    const body = (await response.json()) as {
      ticket: {
        id: string;
        title: string;
        body: string;
        status: string;
        author: { name: string; role: string; email?: string };
        category: { slug: string };
        createdAt: string;
        updatedAt: string;
      };
    };

    expect(response.status).toBe(201);
    expect(body.ticket).toMatchObject({
      title: "Library access point outage",
      body: "The access point drops every five minutes.",
      status: "OPEN",
      author: { name: "Test Student", role: "STUDENT" },
      category: { slug: "networking" },
    });
    expect(body.ticket.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(body.ticket.author).not.toHaveProperty("email");
    expect(body.ticket.createdAt).toEqual(expect.any(String));
    expect(body.ticket.updatedAt).toEqual(expect.any(String));
  });

  test("rejects unauthenticated, invalid, missing, archived, and immutable Ticket mutations", async () => {
    const unauthenticatedResponse = await app.request("/api/tickets", {
      method: "POST",
      headers,
      body: JSON.stringify({
        title: "Unauthenticated",
        body: "Should be rejected.",
        categorySlug: "networking",
      }),
    });
    expect(unauthenticatedResponse.status).toBe(401);

    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    await createCategory(adminCookie, "archived");
    await app.request("/api/forum/categories/archived/archive", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
    });
    const studentCookie = cookieFrom(await signUp("validation@junia.com"));
    const request = (payload: Record<string, unknown>) =>
      app.request("/api/tickets", {
        method: "POST",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify(payload),
      });

    const whitespaceTitle = await request({
      title: "   ",
      body: "Valid body",
      categorySlug: "networking",
    });
    const longTitle = await request({
      title: "x".repeat(161),
      body: "Valid body",
      categorySlug: "networking",
    });
    const whitespaceBody = await request({
      title: "Valid title",
      body: " \n\t ",
      categorySlug: "networking",
    });
    const longBody = await request({
      title: "Valid title",
      body: "x".repeat(20_001),
      categorySlug: "networking",
    });
    const missingCategory = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "missing",
    });
    const invalidCategorySlug = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "Network Support",
    });
    const archivedCategory = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "archived",
    });
    const exactBoundaryResponse = await request({
      title: "t".repeat(160),
      body: "b".repeat(20_000),
      categorySlug: "networking",
    });
    const validResponse = await request({
      title: "Immutable request",
      body: "Original support context.",
      categorySlug: "networking",
    });
    const validBody = (await validResponse.json()) as { ticket: { id: string } };
    const patchResponse = await app.request(`/api/tickets/${validBody.ticket.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ title: "Changed" }),
    });
    const deleteResponse = await app.request(`/api/tickets/${validBody.ticket.id}`, {
      method: "DELETE",
      headers: { origin, cookie: studentCookie },
    });
    const missingCategoryBody = (await missingCategory.json()) as { error: { code: string } };
    const archivedCategoryBody = (await archivedCategory.json()) as { error: { code: string } };
    const invalidCategoryBody = (await invalidCategorySlug.json()) as { error: { code: string } };

    expect(invalidCategorySlug.status).toBe(400);
    expect(invalidCategoryBody.error.code).toBe("INVALID_CATEGORY");

    expect(whitespaceTitle.status).toBe(400);
    expect(longTitle.status).toBe(400);
    expect(whitespaceBody.status).toBe(400);
    expect(longBody.status).toBe(400);
    expect(missingCategory.status).toBe(404);
    expect(archivedCategory.status).toBe(409);
    expect(exactBoundaryResponse.status).toBe(201);
    expect(missingCategoryBody.error.code).toBe("CATEGORY_NOT_FOUND");
    expect(archivedCategoryBody.error.code).toBe("CATEGORY_INACTIVE");
    expect(validResponse.status).toBe(201);
    expect(patchResponse.status).toBe(404);
    expect(deleteResponse.status).toBe(404);
  });

  test("lists visible tickets by meaningful activity with filters and cursor boundaries", async () => {
    const adminCookie = await createStaffCookie();
    const categoryId = await createCategory(adminCookie, "networking");
    const softwareCategoryId = await createCategory(adminCookie, "software");
    const authorId = await createUser("ticket-student@junia.com");
    if (!authorId) throw new Error("Ticket fixture user was not created");

    const ids = {
      newest: "10000000-0000-4000-8000-000000000001",
      older: "10000000-0000-4000-8000-000000000002",
      closed: "10000000-0000-4000-8000-000000000003",
      hidden: "10000000-0000-4000-8000-000000000004",
    };
    await db.insert(ticket).values([
      {
        id: ids.newest,
        title: "Campus network outage",
        body: "The library access point drops connections.",
        authorId,
        categoryId,
        status: "OPEN",
        createdAt: new Date("2026-07-19T10:00:00.000Z"),
        updatedAt: new Date("2026-07-19T12:00:00.000Z"),
      },
      {
        id: ids.older,
        title: "Expired software license",
        body: "The network license prompt appears in Matlab.",
        authorId,
        categoryId: softwareCategoryId,
        status: "RESOLVED",
        createdAt: new Date("2026-07-19T09:00:00.000Z"),
        updatedAt: new Date("2026-07-19T11:00:00.000Z"),
      },
      {
        id: ids.closed,
        title: "Closed historical request",
        body: "This should only appear in the explicit archive filter.",
        authorId,
        categoryId,
        status: "CLOSED",
        createdAt: new Date("2026-07-19T08:00:00.000Z"),
        updatedAt: new Date("2026-07-19T13:00:00.000Z"),
      },
      {
        id: ids.hidden,
        title: "Hidden moderation record",
        body: "This must not appear in any ordinary user feed.",
        authorId,
        categoryId,
        status: "OPEN",
        isVisible: false,
        createdAt: new Date("2026-07-19T07:00:00.000Z"),
        updatedAt: new Date("2026-07-19T14:00:00.000Z"),
      },
    ]);

    const firstResponse = await app.request("/api/tickets?limit=1", {
      headers: { origin, cookie: adminCookie },
    });
    const firstBody = (await firstResponse.json()) as {
      tickets: Array<{ id: string }>;
      nextCursor: string | null;
    };
    expect(firstResponse.status).toBe(200);
    expect(firstBody.tickets.map((item) => item.id)).toEqual([ids.newest]);
    expect(firstBody.nextCursor).toEqual(expect.any(String));

    const feedResponse = await app.request("/api/tickets?limit=50", {
      headers: { origin, cookie: adminCookie },
    });
    const feedBody = (await feedResponse.json()) as { tickets: Array<{ id: string }> };
    expect(feedBody.tickets.map((item) => item.id)).toEqual([ids.newest, ids.older]);
    const hiddenDetailResponse = await app.request(`/api/tickets/${ids.hidden}`, {
      headers: { origin, cookie: adminCookie },
    });
    expect(hiddenDetailResponse.status).toBe(404);

    const secondResponse = await app.request(
      `/api/tickets?limit=1&cursor=${encodeURIComponent(firstBody.nextCursor ?? "")}`,
      { headers: { origin, cookie: adminCookie } },
    );
    const secondBody = (await secondResponse.json()) as { tickets: Array<{ id: string }> };
    expect(secondBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const searchResponse = await app.request("/api/tickets?search=matlab", {
      headers: { origin, cookie: adminCookie },
    });
    const searchBody = (await searchResponse.json()) as { tickets: Array<{ id: string }> };
    expect(searchBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const categoryResponse = await app.request("/api/tickets?category=software", {
      headers: { origin, cookie: adminCookie },
    });
    const categoryBody = (await categoryResponse.json()) as { tickets: Array<{ id: string }> };
    expect(categoryBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const closedResponse = await app.request("/api/tickets?status=CLOSED", {
      headers: { origin, cookie: adminCookie },
    });
    const closedBody = (await closedResponse.json()) as { tickets: Array<{ id: string }> };
    expect(closedBody.tickets.map((item) => item.id)).toEqual([ids.closed]);
  });

  test("returns UUID detail with category, content references, and private author fields omitted", async () => {
    const adminCookie = await createStaffCookie();
    const categoryId = await createCategory(adminCookie, "accounts");
    const authorId = await createUser("detail-student@junia.com");
    if (!authorId) throw new Error("Ticket fixture user was not created");
    const id = "20000000-0000-4000-8000-000000000001";
    await db.insert(ticket).values({
      id,
      title: "Account access issue",
      body: "The portal rejects my current password.",
      authorId,
      categoryId,
      status: "OPEN",
    });

    const response = await app.request(`/api/tickets/${id}`, {
      headers: { origin, cookie: adminCookie },
    });
    const body = (await response.json()) as {
      ticket: {
        id: string;
        author: { name: string; role: string; email?: string };
        category: { slug: string };
        images: unknown[];
        contentReferences: unknown[];
        comments: unknown[];
      };
    };

    expect(response.status).toBe(200);
    expect(body.ticket).toMatchObject({
      id,
      author: { name: "Test Student", role: "STUDENT" },
      category: { slug: "accounts" },
      images: [],
      contentReferences: [],
      comments: [],
    });
    expect(body.ticket.author).not.toHaveProperty("email");
  });
  test("authorizes, validates, attaches, and refreshes a private Image", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "accounts");
    const studentCookie = cookieFrom(await signUp("image-student@junia.com"));
    const png = await sharp({
      create: {
        width: 2,
        height: 3,
        channels: 4,
        background: { r: 245, g: 169, b: 127, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const authorizationResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        fileName: "diagnostic.png",
        contentType: "image/png",
        size: png.byteLength,
      }),
    });
    const authorization = (await authorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    expect(authorizationResponse.status).toBe(201);

    await getImageStorage().put(authorization.image.objectKey, {
      body: png,
      contentType: "image/png",
      contentLength: png.byteLength,
    });
    const completeResponse = await app.request(`/api/images/${authorization.image.id}/complete`, {
      method: "POST",
      headers: { origin, cookie: studentCookie },
    });
    expect(completeResponse.status).toBe(200);

    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Image-backed ticket",
        body: `![Diagnostic screenshot](attachment://${authorization.image.id})`,
        categorySlug: "accounts",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    expect(ticketResponse.status).toBe(201);

    const detailResponse = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: studentCookie },
    });
    const detailBody = (await detailResponse.json()) as {
      ticket: {
        images: Array<{ id: string; url: string; width: number; height: number }>;
        body: string;
      };
    };
    expect(detailBody.ticket.body).toContain(`attachment://${authorization.image.id}`);
    expect(detailBody.ticket.images).toMatchObject([
      {
        id: authorization.image.id,
        url: expect.stringContaining("memory://"),
        width: 2,
        height: 3,
      },
    ]);

    const refreshResponse = await app.request(`/api/images/${authorization.image.id}/url`, {
      headers: { origin, cookie: studentCookie },
    });
    expect(refreshResponse.status).toBe(200);
    expect((await refreshResponse.json()) as { expiresIn: number }).toMatchObject({
      expiresIn: 3600,
    });
  });
  test("rejects external or invalid content and cleans expired quarantine uploads", async () => {
    const unauthenticatedResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers,
      body: JSON.stringify({ fileName: "x.png", contentType: "image/png", size: 4 }),
    });
    expect(unauthenticatedResponse.status).toBe(401);

    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "accounts");
    const studentCookie = cookieFrom(await signUp("image-validation@junia.com"));
    const authorizationResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "invalid.png", contentType: "image/png", size: 4 }),
    });
    const authorization = (await authorizationResponse.json()) as {
      image: { id: string; objectKey: string };
    };
    await getImageStorage().put(authorization.image.objectKey, {
      body: new TextEncoder().encode("nope"),
      contentType: "image/png",
      contentLength: 4,
    });
    const completeResponse = await app.request(`/api/images/${authorization.image.id}/complete`, {
      method: "POST",
      headers: { origin, cookie: studentCookie },
    });
    expect(completeResponse.status).toBe(400);

    const externalResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "External image attempt",
        body: "![remote]( https://evil.example/image.png )",
        categorySlug: "accounts",
      }),
    });
    expect(externalResponse.status).toBe(400);

    const quarantineResponse = await app.request("/api/images/authorize", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ fileName: "stale.png", contentType: "image/png", size: 4 }),
    });
    const quarantine = (await quarantineResponse.json()) as { image: { id: string } };
    await db.execute(
      sql`UPDATE "image" SET "expires_at" = now() - interval '1 hour' WHERE "id" = ${quarantine.image.id}`,
    );
    const cleanupResponse = await app.request("/api/internal/images/cleanup", {
      method: "POST",
      headers: {
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
    });
    expect(cleanupResponse.status).toBe(200);
    expect((await cleanupResponse.json()) as { deleted: number }).toMatchObject({ deleted: 1 });
  });
  test("supports comments, staff response transitions, solutions, and closed boundaries", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("discussion-student@junia.com"));
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Discussion ticket",
        body: "The campus network is unavailable.",
        categorySlug: "networking",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const ticketId = ticketBody.ticket.id;

    const studentCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "The outage started this morning." }),
    });
    const studentCommentBody = (await studentCommentResponse.json()) as {
      comment: { id: string };
    };
    expect(studentCommentResponse.status).toBe(201);

    const staffCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ body: "I am investigating the access point." }),
    });
    const staffCommentBody = (await staffCommentResponse.json()) as {
      comment: { id: string };
      ticket: { status: string };
    };
    expect(staffCommentResponse.status).toBe(201);
    expect(staffCommentBody.ticket.status).toBe("IN_PROGRESS");

    const solutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ commentId: studentCommentBody.comment.id }),
    });
    expect(solutionResponse.status).toBe(200);
    const solutionBody = (await solutionResponse.json()) as { ticket: { status: string } };
    expect(solutionBody.ticket.status).toBe("RESOLVED");

    const detailResponse = await app.request(`/api/tickets/${ticketId}`, {
      headers: { origin, cookie: studentCookie },
    });
    const detailBody = (await detailResponse.json()) as {
      ticket: {
        comments: Array<{ id: string; isSolution: boolean }>;
        repliesCount: number;
      };
    };
    expect(detailBody.ticket.repliesCount).toBe(2);
    expect(detailBody.ticket.comments).toEqual([
      expect.objectContaining({ id: studentCommentBody.comment.id, isSolution: true }),
      expect.objectContaining({ id: staffCommentBody.comment.id, isSolution: false }),
    ]);

    const closeResponse = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ status: "CLOSED" }),
    });
    expect(closeResponse.status).toBe(200);

    const clearClosedSolutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "DELETE",
      headers: { origin, cookie: studentCookie },
    });
    expect(clearClosedSolutionResponse.status).toBe(409);
    const closedCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "A follow-up after closure." }),
    });
    expect(closedCommentResponse.status).toBe(409);
  });
  test("serializes concurrent staff replies into one initial status transition", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "concurrency");
    const studentCookie = cookieFrom(await signUp("concurrency-student@junia.com"));
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Concurrent replies",
        body: "The issue needs coordinated investigation.",
        categorySlug: "concurrency",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    expect(ticketResponse.status).toBe(201);

    const [firstReply, secondReply] = await Promise.all(
      ["First technician reply.", "Second technician reply."].map((body) =>
        app.request(`/api/tickets/${ticketBody.ticket.id}/comments`, {
          method: "POST",
          headers: { ...headers, cookie: adminCookie },
          body: JSON.stringify({ body }),
        }),
      ),
    );
    if (!firstReply || !secondReply) throw new Error("Expected two concurrent replies");

    expect(firstReply.status).toBe(201);
    expect(secondReply.status).toBe(201);
    const historyResponse = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/status-history`,
      { headers: { origin, cookie: adminCookie } },
    );
    const historyBody = (await historyResponse.json()) as {
      history: Array<{ fromStatus: string | null; toStatus: string }>;
    };
    expect(historyResponse.status).toBe(200);
    expect(historyBody.history).toEqual([
      expect.objectContaining({ fromStatus: "OPEN", toStatus: "IN_PROGRESS" }),
    ]);
  });
  test("enforces comment ownership, redaction, status boundaries, and solution replacement", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "lifecycle");
    const authorCookie = cookieFrom(await signUp("lifecycle-author@junia.com"));
    const observerCookie = cookieFrom(await signUp("lifecycle-observer@junia.com"));
    const technicianResponse = await signUp("lifecycle-technician@junia.com");
    const technicianCookie = cookieFrom(technicianResponse);
    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'lifecycle-technician@junia.com'`,
    );

    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Lifecycle ticket",
        body: "The device cannot connect.",
        categorySlug: "lifecycle",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string; status: string } };
    const ticketId = ticketBody.ticket.id;
    expect(ticketResponse.status).toBe(201);
    expect(ticketBody.ticket.status).toBe("OPEN");

    const authorCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "The failure happens after sleep." }),
    });
    const authorComment = (await authorCommentResponse.json()) as { comment: { id: string } };
    expect(authorCommentResponse.status).toBe(201);

    const staffCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ body: "I am checking the access point logs." }),
    });
    expect(staffCommentResponse.status).toBe(201);
    expect((await staffCommentResponse.json()) as { ticket: { status: string } }).toMatchObject({
      ticket: { status: "IN_PROGRESS" },
    });

    const forbiddenEditResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${authorComment.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: observerCookie },
        body: JSON.stringify({ body: "Attempted unauthorized edit." }),
      },
    );
    expect(forbiddenEditResponse.status).toBe(403);

    const editResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${authorComment.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ body: "Updated failure details." }),
      },
    );
    expect(editResponse.status).toBe(200);

    const deleteResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${authorComment.comment.id}`,
      { method: "DELETE", headers: { origin, cookie: authorCookie } },
    );
    const deletedBody = (await deleteResponse.json()) as {
      comment: { body: string; isRedacted: boolean };
    };
    expect(deleteResponse.status).toBe(200);
    expect(deletedBody.comment).toMatchObject({ body: "[REDACTED]", isRedacted: true });

    const editRedactedResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${authorComment.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ body: "Rewritten redacted content." }),
      },
    );
    expect(editRedactedResponse.status).toBe(409);

    const solutionCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ body: "The access point firmware is now updated." }),
    });
    const solutionComment = (await solutionCommentResponse.json()) as { comment: { id: string } };
    expect(solutionCommentResponse.status).toBe(201);

    const solutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: solutionComment.comment.id }),
    });
    expect(solutionResponse.status).toBe(200);
    expect((await solutionResponse.json()) as { ticket: { status: string } }).toMatchObject({
      ticket: { status: "RESOLVED" },
    });

    const followUpResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ body: "Confirming the device reconnects." }),
    });
    const followUp = (await followUpResponse.json()) as { comment: { id: string } };
    expect(followUpResponse.status).toBe(201);

    const replaceResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: followUp.comment.id }),
    });
    expect(replaceResponse.status).toBe(200);
    expect((await replaceResponse.json()) as { ticket: { status: string } }).toMatchObject({
      ticket: { status: "RESOLVED" },
    });

    const protectedEditResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${followUp.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: observerCookie },
        body: JSON.stringify({ body: "Cannot edit an active solution." }),
      },
    );
    expect(protectedEditResponse.status).toBe(409);

    const clearResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "DELETE",
      headers: { origin, cookie: authorCookie },
    });
    expect(clearResponse.status).toBe(200);
    expect((await clearResponse.json()) as { ticket: { status: string } }).toMatchObject({
      ticket: { status: "RESOLVED" },
    });
    const replaceAfterClearResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: solutionComment.comment.id }),
    });
    expect(replaceAfterClearResponse.status).toBe(409);

    const clearedEditResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${followUp.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: observerCookie },
        body: JSON.stringify({ body: "Clarified after clearing the solution." }),
      },
    );
    expect(clearedEditResponse.status).toBe(200);

    const reopenResponse = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ status: "OPEN" }),
    });
    expect(reopenResponse.status).toBe(200);

    const invalidTransitionResponse = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ status: "CLOSED" }),
    });
    expect(invalidTransitionResponse.status).toBe(409);

    const progressResponse = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    expect(progressResponse.status).toBe(200);

    const detailResponse = await app.request(`/api/tickets/${ticketId}`, {
      headers: { origin, cookie: observerCookie },
    });
    const detailBody = (await detailResponse.json()) as {
      ticket: {
        status: string;
        comments: Array<{
          body: string;
          isAuthor: boolean;
          author: { name: string; role: string };
        }>;
      };
    };
    expect(detailResponse.status).toBe(200);
    expect(detailBody.ticket.status).toBe("IN_PROGRESS");
    expect(detailBody.ticket.comments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          body: "[REDACTED]",
          isAuthor: false,
          author: expect.objectContaining({ role: "STUDENT" }),
        }),
        expect.objectContaining({
          body: "Clarified after clearing the solution.",
          isAuthor: true,
          author: expect.objectContaining({ role: "STUDENT" }),
        }),
      ]),
    );
  });
  test("rejects unsafe Markdown independently at the API boundary", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("markdown-student@junia.com"));

    const unsafeTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Unsafe Markdown",
        body: "<script>alert('xss')</script>",
        categorySlug: "networking",
      }),
    });
    expect(unsafeTicketResponse.status).toBe(400);

    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Safe Markdown",
        body: "**Bold diagnostic details**\n\nUse data: center for alignment.",
        categorySlug: "networking",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const unsafeCommentResponse = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments`,
      {
        method: "POST",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ body: "![external image](https://evil.example/x.png)" }),
      },
    );

    expect(ticketResponse.status).toBe(201);
    expect(unsafeCommentResponse.status).toBe(400);
  });
});

describe("staff administration and audit", () => {
  test("secures role management, protects the final Admin, and exposes status history to staff", async () => {
    const adminResponse = await signUp("audit-admin@junia.com");
    const adminCookie = cookieFrom(adminResponse);
    await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email: "audit-admin@junia.com" }),
    });

    const studentCookie = cookieFrom(await signUp("managed-student@junia.com"));
    const technicianCookie = cookieFrom(await signUp("managed-technician@junia.com"));
    const managedStudent = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "managed-student@junia.com"),
    });
    const adminUser = await db.query.user.findFirst({
      where: (fields, operators) => operators.eq(fields.email, "audit-admin@junia.com"),
    });
    expect(managedStudent).toBeDefined();
    expect(adminUser).toBeDefined();

    const forbidden = await app.request("/api/admin/users", {
      headers: { origin, cookie: studentCookie },
    });
    expect(forbidden.status).toBe(403);
    const listResponse = await app.request("/api/admin/users", {
      headers: { origin, cookie: adminCookie },
    });
    const listBody = (await listResponse.json()) as {
      users: Array<{ email: string; role: string }>;
    };
    expect(listResponse.status).toBe(200);
    expect(listBody.users).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: "managed-student@junia.com", role: "STUDENT" }),
      ]),
    );

    const promoteResponse = await app.request(`/api/admin/users/${managedStudent!.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "TECHNICIAN" }),
    });
    expect(promoteResponse.status).toBe(200);

    const staleSessionResponse = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ name: "Audit", slug: "audit" }),
    });
    expect(staleSessionResponse.status).toBe(201);

    const finalAdminResponse = await app.request(`/api/admin/users/${adminUser!.id}/role`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ role: "STUDENT" }),
    });
    const observerCookie = cookieFrom(await signUp("audit-observer@junia.com"));
    expect(finalAdminResponse.status).toBe(409);

    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'managed-technician@junia.com'`,
    );
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Audit trail",
        body: "Need a status history.",
        categorySlug: "audit",
      }),
    });
    const ticket = (await ticketResponse.json()) as { ticket: { id: string } };
    await app.request(`/api/tickets/${ticket.ticket.id}/status`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });

    const historyResponse = await app.request(`/api/tickets/${ticket.ticket.id}/status-history`, {
      headers: { origin, cookie: technicianCookie },
    });
    const history = (await historyResponse.json()) as {
      history: Array<{ fromStatus: string | null; toStatus: string; changedBy: { name: string } }>;
    };
    expect(historyResponse.status).toBe(200);
    expect(history.history).toEqual([
      expect.objectContaining({
        fromStatus: "OPEN",
        toStatus: "IN_PROGRESS",
        changedBy: expect.objectContaining({ name: "Test Student" }),
      }),
    ]);

    const privateHistoryResponse = await app.request(
      `/api/tickets/${ticket.ticket.id}/status-history`,
      { headers: { origin, cookie: observerCookie } },
    );
    expect(privateHistoryResponse.status).toBe(403);
  });
});
describe("reports and moderation queue", () => {
  async function bootstrapAdmin(email: string) {
    const adminCookie = cookieFrom(await signUp(email));
    const response = await app.request("/api/bootstrap/admin", {
      method: "POST",
      headers: {
        ...headers,
        "x-bootstrap-token":
          process.env.ADMIN_BOOTSTRAP_TOKEN ?? process.env.BETTER_AUTH_SECRET ?? "",
      },
      body: JSON.stringify({ email }),
    });
    expect(response.status).toBe(200);
    return adminCookie;
  }

  async function createCategory(cookie: string) {
    const response = await app.request("/api/forum/categories", {
      method: "POST",
      headers: { ...headers, cookie },
      body: JSON.stringify({ name: "Networking", slug: "networking" }),
    });
    expect(response.status).toBe(201);
  }

  test("restricts Reports to staff and preserves a moderation decision audit", async () => {
    const adminCookie = await bootstrapAdmin("moderation-admin@junia.com");
    const technicianCookie = cookieFrom(await signUp("moderation-tech@junia.com"));
    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'moderation-tech@junia.com'`,
    );
    const studentCookie = cookieFrom(await signUp("moderation-student@junia.com"));
    await createCategory(adminCookie);
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Reportable ticket",
        body: "Content awaiting review.",
        categorySlug: "networking",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };

    const forbidden = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ ticketId: ticketBody.ticket.id, reason: "SPAM" }),
    });
    const reportResponse = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({
        ticketId: ticketBody.ticket.id,
        reason: "ABUSE",
        detail: "Needs staff review.",
      }),
    });
    const reportBody = (await reportResponse.json()) as { report: { id: string } };
    expect(forbidden.status).toBe(403);
    expect(reportResponse.status).toBe(201);

    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    const queue = (await queueResponse.json()) as { reports: Array<{ id: string }> };
    expect(queueResponse.status).toBe(200);
    expect(queue.reports).toEqual([expect.objectContaining({ id: reportBody.report.id })]);

    const resolution = await app.request(`/api/admin/reports/${reportBody.report.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ decision: "REMOVED", reason: "Confirmed abuse" }),
    });
    expect(resolution.status).toBe(200);
    const hiddenForObserver = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: technicianCookie },
    });
    expect(hiddenForObserver.status).toBe(404);

    const auditResponse = await app.request("/api/admin/moderation/audit", {
      headers: { origin, cookie: adminCookie },
    });
    const audit = (await auditResponse.json()) as {
      audit: Array<{ action: string; targetId: string }>;
    };
    expect(auditResponse.status).toBe(200);
    expect(audit.audit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: "SOFT_HIDDEN", targetId: ticketBody.ticket.id }),
      ]),
    );
  });

  test("keeps held content private, then publishes an Admin-approved Ticket", async () => {
    const adminCookie = await bootstrapAdmin("held-admin@junia.com");
    const authorCookie = cookieFrom(await signUp("held-author@junia.com"));
    const observerCookie = cookieFrom(await signUp("held-observer@junia.com"));
    await createCategory(adminCookie);
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Held content",
        body: "Pending moderation.",
        categorySlug: "networking",
      }),
    });
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    await db.execute(
      sql`UPDATE "ticket" SET moderation_status = 'PENDING', is_visible = false WHERE id = ${ticketBody.ticket.id}`,
    );

    const observerList = await app.request("/api/tickets", {
      headers: { origin, cookie: observerCookie },
    });
    const authorList = await app.request("/api/tickets", {
      headers: { origin, cookie: authorCookie },
    });
    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    const observerBody = (await observerList.json()) as { tickets: Array<{ id: string }> };
    const authorBody = (await authorList.json()) as { tickets: Array<{ id: string }> };
    const queue = (await queueResponse.json()) as { tickets: Array<{ id: string }> };
    expect(observerBody.tickets.some((ticket) => ticket.id === ticketBody.ticket.id)).toBe(false);
    expect(authorBody.tickets.some((ticket) => ticket.id === ticketBody.ticket.id)).toBe(true);
    expect(queue.tickets).toEqual([expect.objectContaining({ id: ticketBody.ticket.id })]);

    const approval = await app.request(
      `/api/admin/moderation/TICKET/${ticketBody.ticket.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "APPROVED" }),
      },
    );
    expect(approval.status).toBe(200);
    const published = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: observerCookie },
    });
    expect(published.status).toBe(200);
  });
  test("automatically holds insulting content and exposes generic rejection feedback", async () => {
    const adminCookie = await bootstrapAdmin("automatic-hold-admin@junia.com");
    const authorCookie = cookieFrom(await signUp("automatic-hold-author@junia.com"));
    const observerCookie = cookieFrom(await signUp("automatic-hold-observer@junia.com"));
    await createCategory(adminCookie);
    const heldTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Automatic review",
        body: "This contains shit and must be reviewed.",
        categorySlug: "networking",
      }),
    });
    const heldTicket = (await heldTicketResponse.json()) as {
      ticket: { id: string; moderationStatus: string };
    };
    expect(heldTicketResponse.status).toBe(201);
    expect(heldTicket.ticket.moderationStatus).toBe("PENDING");

    const safeTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Comment review target",
        body: "A normal support request.",
        categorySlug: "networking",
      }),
    });
    const safeTicket = (await safeTicketResponse.json()) as { ticket: { id: string } };
    const heldCommentResponse = await app.request(`/api/tickets/${safeTicket.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ body: "merde needs review" }),
    });
    const heldComment = (await heldCommentResponse.json()) as {
      comment: { id: string; moderationStatus: string };
    };
    expect(heldCommentResponse.status).toBe(201);
    expect(heldComment.comment.moderationStatus).toBe("PENDING");

    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    const queue = (await queueResponse.json()) as {
      tickets: Array<{ id: string }>;
      comments: Array<{ id: string }>;
    };
    expect(queue.tickets).toEqual([expect.objectContaining({ id: heldTicket.ticket.id })]);
    expect(queue.comments).toEqual([expect.objectContaining({ id: heldComment.comment.id })]);

    const rejection = await app.request(
      `/api/admin/moderation/COMMENT/${heldComment.comment.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "REJECTED" }),
      },
    );
    expect(rejection.status).toBe(200);
    const authorDetail = await app.request(`/api/tickets/${safeTicket.ticket.id}`, {
      headers: { origin, cookie: observerCookie },
    });
    const authorDetailBody = (await authorDetail.json()) as {
      ticket: { comments: Array<{ moderationMessage: string | null }> };
    };
    expect(authorDetailBody.ticket.comments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          moderationMessage: "Content was rejected by moderation policy.",
        }),
      ]),
    );
  });
});
