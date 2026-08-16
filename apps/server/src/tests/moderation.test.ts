import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);

describe("reports and moderation queue", () => {
  async function createAdminCookie(email: string) {
    const adminCookie = cookieFrom(await signUp(email));
    await db.execute(sql`UPDATE "user" SET role = 'ADMIN' WHERE email = ${email}`);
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

  test("validates reports and protects moderation endpoints by role", async () => {
    const adminCookie = await createAdminCookie("report-validation-admin@junia.com");
    const studentCookie = cookieFrom(await signUp("report-validation-student@junia.com"));
    await createCategory(adminCookie);
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Report target",
        body: "A report target.",
        categorySlug: "networking",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };

    const malformed = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: "{",
    });
    const invalid = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ reason: "SPAM" }),
    });
    const missing = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        ticketId: "00000000-0000-4000-8000-000000000099",
        reason: "SPAM",
      }),
    });
    const created = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ ticketId: ticketBody.ticket.id, reason: "SPAM" }),
    });
    const duplicate = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ ticketId: ticketBody.ticket.id, reason: "SPAM" }),
    });
    const studentQueue = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: studentCookie },
    });
    const studentAudit = await app.request("/api/admin/moderation/audit", {
      headers: { origin, cookie: studentCookie },
    });
    const studentResolution = await app.request(
      "/api/admin/reports/00000000-0000-4000-8000-000000000099",
      {
        method: "PATCH",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ decision: "APPROVED" }),
      },
    );
    const studentDecision = await app.request(
      "/api/admin/moderation/TICKET/00000000-0000-4000-8000-000000000099/decision",
      {
        method: "POST",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ decision: "APPROVED" }),
      },
    );

    expect(malformed.status).toBe(400);
    expect(invalid.status).toBe(400);
    expect(missing.status).toBe(404);
    expect(created.status).toBe(201);
    expect(duplicate.status).toBe(409);
    expect(studentQueue.status).toBe(403);
    expect(studentAudit.status).toBe(403);
    expect(studentResolution.status).toBe(403);
    expect(studentDecision.status).toBe(403);
  });

  test("allows any signed-in user to report and records the Admin decision audit", async () => {
    const adminCookie = await createAdminCookie("moderation-admin@junia.com");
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
    // SAFETY: Ticket creation endpoint returns created ticket.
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
    // SAFETY: Report creation endpoint returns created report.
    const reportBody = (await reportResponse.json()) as { report: { id: string } };
    expect(studentReport.status).toBe(201);
    expect(reportResponse.status).toBe(201);

    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Moderation queue endpoint returns list of items.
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
    // SAFETY: Moderation audit log endpoint returns audit entries array.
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
    const adminCookie = await createAdminCookie("held-admin@junia.com");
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
    // SAFETY: Ticket creation endpoint returns created ticket.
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
    // SAFETY: Ticket list endpoint returns tickets array.
    const observerBody = (await observerList.json()) as { tickets: Array<{ id: string }> };
    // SAFETY: Ticket list endpoint returns tickets array.
    const authorBody = (await authorList.json()) as { tickets: Array<{ id: string }> };
    // SAFETY: Moderation queue endpoint returns list of items.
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
  test("handles comment reports and deleted report targets", async () => {
    const adminCookie = await createAdminCookie("report-comment-admin@junia.com");
    const authorCookie = cookieFrom(await signUp("report-comment-author@junia.com"));
    const reporterCookie = cookieFrom(await signUp("report-comment-reporter@junia.com"));
    await createCategory(adminCookie);
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Comment report target",
        body: "Target body.",
        categorySlug: "networking",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const commentResponse = await app.request(`/api/tickets/${ticketBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "Comment to report." }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const commentBody = (await commentResponse.json()) as { comment: { id: string } };
    const commentReport = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: reporterCookie },
      body: JSON.stringify({
        commentId: commentBody.comment.id,
        reason: "ABUSE",
        detail: "Review this",
      }),
    });
    const queue = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Moderation queue returns items array.
    const queueBody = (await queue.json()) as {
      items: Array<{ target: { type: string; id: string }; targetPreview: unknown }>;
    };
    expect(commentResponse.status).toBe(201);
    expect(commentReport.status).toBe(201);
    expect(queueBody.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          target: { type: "COMMENT", id: commentBody.comment.id },
          targetPreview: { body: "Comment to report." },
        }),
      ]),
    );

    // SAFETY: Report creation endpoint returns created report.
    const reportBody = (await commentReport.json()) as { report: { id: string } };
    const invalidId = await app.request("/api/admin/reports/not-a-uuid", {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ decision: "APPROVED" }),
    });
    const invalidBody = await app.request(`/api/admin/reports/${reportBody.report.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: "{",
    });
    const missingReport = await app.request(
      "/api/admin/reports/00000000-0000-4000-8000-000000000099",
      {
        method: "PATCH",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "APPROVED" }),
      },
    );
    const deletedTicketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Delete report target",
        body: "Delete me.",
        categorySlug: "networking",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket.
    const deletedTicket = (await deletedTicketResponse.json()) as { ticket: { id: string } };
    const deletedReport = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: reporterCookie },
      body: JSON.stringify({ ticketId: deletedTicket.ticket.id, reason: "SPAM" }),
    });
    // SAFETY: Report creation endpoint returns created report.
    const deletedReportBody = (await deletedReport.json()) as { report: { id: string } };
    const deleted = await app.request(`/api/admin/reports/${deletedReportBody.report.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ decision: "DELETED", reason: "Removed" }),
    });
    const deletedDetail = await app.request(`/api/tickets/${deletedTicket.ticket.id}`, {
      headers: { origin, cookie: authorCookie },
    });
    const redactedCommentReport = await app.request(`/api/admin/reports/${reportBody.report.id}`, {
      method: "PATCH",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ decision: "REDACTED", reason: "Comment redacted" }),
    });
    const secondCommentResponse = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments`,
      {
        method: "POST",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ body: "Second comment to delete." }),
      },
    );
    // SAFETY: Comment creation endpoint returns created comment.
    const secondComment = (await secondCommentResponse.json()) as { comment: { id: string } };
    const secondCommentReport = await app.request("/api/forum/reports", {
      method: "POST",
      headers: { ...headers, cookie: reporterCookie },
      body: JSON.stringify({ commentId: secondComment.comment.id, reason: "SPAM" }),
    });
    // SAFETY: Report creation endpoint returns created report.
    const secondCommentReportBody = (await secondCommentReport.json()) as {
      report: { id: string };
    };
    const deletedComment = await app.request(
      `/api/admin/reports/${secondCommentReportBody.report.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "DELETED" }),
      },
    );

    expect(invalidId.status).toBe(400);
    expect(invalidBody.status).toBe(400);
    expect(missingReport.status).toBe(404);
    expect(deleted.status).toBe(200);
    expect(deletedDetail.status).toBe(404);
    expect(redactedCommentReport.status).toBe(200);
    expect(secondCommentResponse.status).toBe(201);
    expect(secondCommentReport.status).toBe(201);
    expect(deletedComment.status).toBe(200);
  });

  test("automatically holds insulting content and exposes generic rejection feedback", async () => {
    const adminCookie = await createAdminCookie("automatic-hold-admin@junia.com");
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
    // SAFETY: Ticket creation endpoint returns created ticket.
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
    // SAFETY: Ticket creation endpoint returns created ticket.
    const safeTicket = (await safeTicketResponse.json()) as { ticket: { id: string } };
    const heldCommentResponse = await app.request(`/api/tickets/${safeTicket.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ body: "merde needs review" }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const heldComment = (await heldCommentResponse.json()) as {
      comment: { id: string; moderationStatus: string };
    };
    const heldDeleteCommentResponse = await app.request(
      `/api/tickets/${safeTicket.ticket.id}/comments`,
      {
        method: "POST",
        headers: { ...headers, cookie: observerCookie },
        body: JSON.stringify({ body: "merde delete this" }),
      },
    );
    // SAFETY: Comment creation endpoint returns created comment.
    const heldDeleteComment = (await heldDeleteCommentResponse.json()) as {
      comment: { id: string };
    };
    expect(heldCommentResponse.status).toBe(201);
    expect(heldDeleteCommentResponse.status).toBe(201);
    expect(heldComment.comment.moderationStatus).toBe("PENDING");

    const queueResponse = await app.request("/api/admin/moderation", {
      headers: { origin, cookie: adminCookie },
    });
    // SAFETY: Moderation queue endpoint returns list of items.
    const queue = (await queueResponse.json()) as { items: Array<{ target: { id: string } }> };
    expect(queue.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ target: expect.objectContaining({ id: heldTicket.ticket.id }) }),
        expect.objectContaining({
          target: expect.objectContaining({ id: heldComment.comment.id }),
        }),
      ]),
    );

    const invalidTarget = await app.request(
      "/api/admin/moderation/OTHER/00000000-0000-4000-8000-000000000099/decision",
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "APPROVED" }),
      },
    );
    const invalidDecision = await app.request(
      `/api/admin/moderation/COMMENT/${heldComment.comment.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: "{",
      },
    );
    const rejection = await app.request(
      `/api/admin/moderation/COMMENT/${heldComment.comment.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "REDACTED" }),
      },
    );
    const deletedTicket = await app.request(
      `/api/admin/moderation/TICKET/${heldTicket.ticket.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "DELETED" }),
      },
    );
    expect(invalidTarget.status).toBe(400);
    expect(invalidDecision.status).toBe(400);
    expect(rejection.status).toBe(200);
    expect(deletedTicket.status).toBe(200);
    const deletedComment = await app.request(
      `/api/admin/moderation/COMMENT/${heldDeleteComment.comment.id}/decision`,
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ decision: "DELETED" }),
      },
    );
    expect(deletedComment.status).toBe(200);
    const authorDetail = await app.request(`/api/tickets/${safeTicket.ticket.id}`, {
      headers: { origin, cookie: observerCookie },
    });
    // SAFETY: Ticket detail endpoint returns ticket with comments.
    const authorDetailBody = (await authorDetail.json()) as {
      ticket: { comments: Array<{ isRedacted: boolean }> };
    };
    expect(authorDetailBody.ticket.comments).toEqual(
      expect.arrayContaining([expect.objectContaining({ isRedacted: true })]),
    );
  });
});
