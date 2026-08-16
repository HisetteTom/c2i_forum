import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, ticket, headers, origin, signUp, cookieFrom } from "./test-utils";
import { createStaffCookie, createCategory, createUser } from "./ticket-fixtures";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);
describe("ticket discovery", () => {
  test("requires authentication for ticket listing and detail", async () => {
    const listResponse = await app.request("/api/tickets");
    const detailResponse = await app.request("/api/tickets/00000000-0000-0000-0000-000000000000");

    expect(listResponse.status).toBe(401);
    expect(detailResponse.status).toBe(401);
  });

  test("rejects malformed listing, cursor, detail, and create requests", async () => {
    const studentCookie = cookieFrom(await signUp("ticket-query-errors@junia.com"));
    const invalidQuery = await app.request("/api/tickets?limit=0", {
      headers: { origin, cookie: studentCookie },
    });
    const invalidCursor = await app.request("/api/tickets?cursor=not-a-cursor", {
      headers: { origin, cookie: studentCookie },
    });
    const invalidId = await app.request("/api/tickets/not-a-uuid", {
      headers: { origin, cookie: studentCookie },
    });
    const missingId = await app.request("/api/tickets/00000000-0000-4000-8000-000000000099", {
      headers: { origin, cookie: studentCookie },
    });
    const malformedCreate = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: "{",
    });

    expect(invalidQuery.status).toBe(400);
    expect(invalidCursor.status).toBe(400);
    expect(invalidId.status).toBe(400);
    expect(missingId.status).toBe(404);
    expect(malformedCreate.status).toBe(400);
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
    // SAFETY: Ticket creation endpoint returns created ticket.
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
    type TicketTestPayload = Record<string, string | number | boolean | null | undefined>;
    const request = (payload: TicketTestPayload) =>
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
      body: "   ",
      categorySlug: "networking",
    });
    const longBody = await request({
      title: "Valid title",
      body: "b".repeat(20_001),
      categorySlug: "networking",
    });
    const missingCategory = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "missing",
    });
    const archivedCategory = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "archived",
    });
    const invalidCategorySlug = await request({
      title: "Valid title",
      body: "Valid body",
      categorySlug: "invalid slug",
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
    // SAFETY: Ticket creation endpoint returns created ticket.
    const validBody = (await validResponse.json()) as { ticket: { id: string } };
    const duplicateResponse = await request({
      title: "Immutable request",
      body: "Original support context.",
      categorySlug: "networking",
    });
    const patchResponse = await app.request(`/api/tickets/${validBody.ticket.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ title: "Changed" }),
    });
    const deleteResponse = await app.request(`/api/tickets/${validBody.ticket.id}`, {
      method: "DELETE",
      headers: { origin, cookie: studentCookie },
    });
    // SAFETY: Missing category error response returns error code.
    const missingCategoryBody = (await missingCategory.json()) as { error: { code: string } };
    // SAFETY: Archived category error response returns error code.
    const archivedCategoryBody = (await archivedCategory.json()) as { error: { code: string } };
    // SAFETY: Invalid category slug error response returns error code.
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
    expect(duplicateResponse.status).toBe(409);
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
    // SAFETY: Ticket list endpoint returns tickets array and nextCursor.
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
    // SAFETY: Ticket list endpoint returns tickets array.
    const feedBody = (await feedResponse.json()) as { tickets: Array<{ id: string }> };
    expect(feedBody.tickets.map((item) => item.id)).toEqual([ids.newest, ids.older]);
    const hiddenDetailResponse = await app.request(`/api/tickets/${ids.hidden}`, {
      headers: { origin, cookie: adminCookie },
    });
    expect(hiddenDetailResponse.status).toBe(404);

    const pageTwoResponse = await app.request("/api/tickets?limit=1&page=2", {
      headers: { origin, cookie: adminCookie },
    });
    expect(pageTwoResponse.status).toBe(200);
    // SAFETY: Ticket list endpoint returns paginated ticket metadata.
    const pageTwoBody = (await pageTwoResponse.json()) as {
      tickets: Array<{ id: string }>;
      totalCount: number;
      totalPages: number;
      page: number;
    };
    expect(pageTwoBody.tickets.map((item) => item.id)).toEqual([ids.older]);
    expect(pageTwoBody.totalCount).toBe(2);
    expect(pageTwoBody.totalPages).toBe(2);
    expect(pageTwoBody.page).toBe(2);

    const secondResponse = await app.request(
      `/api/tickets?limit=1&cursor=${encodeURIComponent(firstBody.nextCursor ?? "")}`,
      { headers: { origin, cookie: adminCookie } },
    );
    // SAFETY: Ticket list endpoint returns tickets array.
    const secondBody = (await secondResponse.json()) as { tickets: Array<{ id: string }> };
    expect(secondBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const searchResponse = await app.request("/api/tickets?search=matlab", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Ticket search endpoint returns tickets array.
    const searchBody = (await searchResponse.json()) as { tickets: Array<{ id: string }> };
    expect(searchBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const categoryResponse = await app.request("/api/tickets?category=software", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Ticket category query returns tickets array.
    const categoryBody = (await categoryResponse.json()) as { tickets: Array<{ id: string }> };
    expect(categoryBody.tickets.map((item) => item.id)).toEqual([ids.older]);

    const closedResponse = await app.request("/api/tickets?status=CLOSED", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Ticket status query returns tickets array.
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
    // SAFETY: Ticket detail endpoint returns ticket with author and category info.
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

  test("returns only a markdown excerpt in list feed while detail returns the full body", async () => {
    const adminCookie = await createStaffCookie();
    const categoryId = await createCategory(adminCookie, "truncation-test");
    const authorId = await createUser("truncation-student@junia.com");
    if (!authorId) throw new Error("Ticket fixture user was not created");
    const id = "30000000-0000-4000-8000-000000000001";
    const longBody = `# Header\n\n${"This is a long body paragraph. ".repeat(50)}`;

    await db.insert(ticket).values({
      id,
      title: "Long Markdown Ticket",
      body: longBody,
      authorId,
      categoryId,
      status: "OPEN",
    });

    const listRes = await app.request("/api/tickets", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Ticket list returns array of tickets with bodyExcerpt.
    const listData = (await listRes.json()) as {
      tickets: Array<{ id: string; body?: string; bodyExcerpt: string }>;
    };
    const listTicket = listData.tickets.find((t) => t.id === id);
    expect(listTicket).toBeDefined();
    expect(listTicket).not.toHaveProperty("body");
    expect(listTicket?.bodyExcerpt).toBeDefined();

    const detailRes = await app.request(`/api/tickets/${id}`, {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Ticket detail returns ticket with full body string.
    const detailData = (await detailRes.json()) as { ticket: { id: string; body: string } };
    expect(detailData.ticket.body).toEqual(longBody);
  });
});
