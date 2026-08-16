import { beforeEach, describe, expect, test } from "vitest";

import app from "../index";
import { createCategory, createStaffCookie } from "./ticket-fixtures";
import { cookieFrom, headers, resetDatabase, signUp, sql, db } from "./test-utils";

beforeEach(resetDatabase);

describe("ticket triage and notifications", () => {
  test("lets staff prioritize and claim tickets, then informs the author", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "triage");
    const authorCookie = cookieFrom(await signUp("triage-author@junia.com"));
    const technicianCookie = cookieFrom(await signUp("triage-technician@junia.com"));
    await db.execute(
      sql`UPDATE "user" SET role = 'TECHNICIAN' WHERE email = 'triage-technician@junia.com'`,
    );

    const created = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Sample ticket",
        body: "The projector will not turn on.",
        categorySlug: "triage",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket with ID.
    const { ticket } = (await created.json()) as { ticket: { id: string } };

    const claim = await app.request(`/api/tickets/${ticket.id}/claim`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
    });
    // SAFETY: Ticket claim endpoint returns ticket with assignee ID.
    const claimBody = (await claim.json()) as { ticket: { assigneeId: string | null } };
    expect(claim.status).toBe(200);
    expect(claimBody.ticket.assigneeId).not.toBeNull();

    const comment = await app.request(`/api/tickets/${ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ body: "I am investigating the power circuit." }),
    });
    expect(comment.status).toBe(201);

    const inbox = await app.request("/api/notifications", {
      headers: { ...headers, cookie: authorCookie },
    });
    // SAFETY: Notifications inbox endpoint returns items array.
    const inboxBody = (await inbox.json()) as {
      items: Array<{ id: string; type: string; readAt: string | null }>;
    };
    expect(inbox.status).toBe(200);
    expect(inboxBody.items.map((item) => item.type)).toEqual(
      expect.arrayContaining(["TICKET_ASSIGNED", "TICKET_COMMENTED"]),
    );

    const markRead = await app.request(`/api/notifications/${inboxBody.items[0]?.id}/read`, {
      method: "PATCH",
      headers: { ...headers, cookie: authorCookie },
    });
    expect(markRead.status).toBe(200);

    // Test mark all read
    const markAll = await app.request("/api/notifications/read-all", {
      method: "PATCH",
      headers: { ...headers, cookie: authorCookie },
    });
    expect(markAll.status).toBe(200);

    // Test delete single notification
    const deleteOne = await app.request(`/api/notifications/${inboxBody.items[0]?.id}`, {
      method: "DELETE",
      headers: { ...headers, cookie: authorCookie },
    });
    expect(deleteOne.status).toBe(200);

    // Test clear remaining read notifications
    const clearRead = await app.request("/api/notifications?filter=read", {
      method: "DELETE",
      headers: { ...headers, cookie: authorCookie },
    });
    expect(clearRead.status).toBe(200);
  });

  test("bounds ticket detail comments and follows the next cursor", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "pagination");
    const authorCookie = cookieFrom(await signUp("pagination-author@junia.com"));
    const author = await db.execute<{ id: string }>(
      sql`SELECT id FROM "user" WHERE email = 'pagination-author@junia.com'`,
    );
    const created = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Long discussion",
        body: "A ticket with many replies.",
        categorySlug: "pagination",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket with ID.
    const { ticket } = (await created.json()) as { ticket: { id: string } };
    await db.execute(sql`
      INSERT INTO "comment" (ticket_id, author_id, body, created_at, updated_at)
      SELECT ${ticket.id}, ${author.rows[0]?.id}, 'Reply ' || series,
        now() + (series * interval '1 second'),
        now() + (series * interval '1 second')
      FROM generate_series(1, 51) AS series
    `);

    const firstPage = await app.request(`/api/tickets/${ticket.id}`, {
      headers: { ...headers, cookie: authorCookie },
    });
    // SAFETY: Ticket detail endpoint returns ticket with comments array and next cursor.
    const firstBody = (await firstPage.json()) as {
      ticket: { comments: unknown[]; commentsNextCursor: string | null };
    };
    expect(firstPage.status).toBe(200);
    expect(firstBody.ticket.comments).toHaveLength(50);
    expect(firstBody.ticket.commentsNextCursor).toBeTruthy();

    const secondPage = await app.request(
      `/api/tickets/${ticket.id}?commentsCursor=${encodeURIComponent(firstBody.ticket.commentsNextCursor ?? "")}`,
      { headers: { ...headers, cookie: authorCookie } },
    );
    // SAFETY: Ticket detail endpoint returns ticket with comments array and next cursor.
    const secondBody = (await secondPage.json()) as {
      ticket: { comments: unknown[]; commentsNextCursor: string | null };
    };
    expect(secondPage.status).toBe(200);
    expect(secondBody.ticket.comments).toHaveLength(1);
    expect(secondBody.ticket.commentsNextCursor).toBeNull();
  });
});
