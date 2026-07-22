import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { db, sql, headers, origin, signUp, cookieFrom } from "./test-utils";
import { createStaffCookie, createCategory } from "./ticket-fixtures";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);
describe("ticket discovery", () => {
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
