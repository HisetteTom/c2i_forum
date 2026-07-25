import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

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

  test("allows any signed-in user to report and records the Admin decision audit", async () => {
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

    const studentReport = await app.request("/api/forum/reports", {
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
    expect(studentReport.status).toBe(201);
    expect(reportResponse.status).toBe(201);

    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    const queue = (await queueResponse.json()) as { items: Array<{ id: string; source: string }> };
    expect(queueResponse.status).toBe(200);
    expect(queue.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: reportBody.report.id, source: "REPORT" }),
      ]),
    );

    const resolution = await app.request(`/api/admin/reports/${reportBody.report.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ decision: "REDACTED", reason: "Confirmed abuse" }),
    });
    expect(resolution.status).toBe(200);
    const redactedForObserver = await app.request(`/api/tickets/${ticketBody.ticket.id}`, {
      headers: { origin, cookie: technicianCookie },
    });
    expect(redactedForObserver.status).toBe(200);

    const auditResponse = await app.request("/api/admin/moderation/audit", {
      headers: { origin, cookie: adminCookie },
    });
    const audit = (await auditResponse.json()) as {
      audit: Array<{ action: string; source: string; targetId: string }>;
    };
    expect(auditResponse.status).toBe(200);
    expect(audit.audit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "REDACTED",
          source: "REPORT",
          targetId: ticketBody.ticket.id,
        }),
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
    const queue = (await queueResponse.json()) as {
      items: Array<{ target: { id: string }; source: string }>;
    };
    expect(observerBody.tickets.some((ticket) => ticket.id === ticketBody.ticket.id)).toBe(false);
    expect(authorBody.tickets.some((ticket) => ticket.id === ticketBody.ticket.id)).toBe(true);
    expect(queue.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: expect.objectContaining({ id: ticketBody.ticket.id }),
          source: "HELD",
        }),
      ]),
    );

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
    const queue = (await queueResponse.json()) as { items: Array<{ target: { id: string } }> };
    expect(queue.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target: expect.objectContaining({ id: heldTicket.ticket.id }) }),
        expect.objectContaining({
          target: expect.objectContaining({ id: heldComment.comment.id }),
        }),
      ]),
    );

    const rejection = await app.request(
      `/api/admin/moderation/COMMENT/${heldComment.comment.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "REDACTED" }),
      },
    );
    expect(rejection.status).toBe(200);
    const authorDetail = await app.request(`/api/tickets/${safeTicket.ticket.id}`, {
      headers: { origin, cookie: observerCookie },
    });
    const authorDetailBody = (await authorDetail.json()) as {
      ticket: { comments: Array<{ isRedacted: boolean }> };
    };
    expect(authorDetailBody.ticket.comments).toEqual(
      expect.arrayContaining([expect.objectContaining({ isRedacted: true })]),
    );
  });
});
