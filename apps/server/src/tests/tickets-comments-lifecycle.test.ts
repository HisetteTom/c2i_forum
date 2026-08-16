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
    // SAFETY: Ticket creation endpoint returns created ticket.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string; status: string } };
    const ticketId = ticketBody.ticket.id;
    expect(ticketResponse.status).toBe(201);
    expect(ticketBody.ticket.status).toBe("OPEN");

    const authorCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "The failure happens after sleep." }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const authorComment = (await authorCommentResponse.json()) as { comment: { id: string } };
    expect(authorCommentResponse.status).toBe(201);

    const staffCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ body: "I am checking the access point logs." }),
    });
    expect(staffCommentResponse.status).toBe(201);
    // SAFETY: Staff comment creation endpoint returns updated ticket status.
    const staffCommentBody = (await staffCommentResponse.json()) as { ticket: { status: string } };
    expect(staffCommentBody).toMatchObject({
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
    // SAFETY: Comment deletion endpoint returns redacted comment.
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
    const deleteRedactedResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${authorComment.comment.id}`,
      { method: "DELETE", headers: { origin, cookie: authorCookie } },
    );
    const solutionRedactedResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: authorComment.comment.id }),
    });
    expect(deleteRedactedResponse.status).toBe(409);
    expect(solutionRedactedResponse.status).toBe(500);

    const solutionCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: technicianCookie },
      body: JSON.stringify({ body: "The access point firmware is now updated." }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const solutionComment = (await solutionCommentResponse.json()) as { comment: { id: string } };
    expect(solutionCommentResponse.status).toBe(201);

    const solutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: solutionComment.comment.id }),
    });
    expect(solutionResponse.status).toBe(200);
    // SAFETY: Ticket solution endpoint returns updated ticket status.
    const solutionBody = (await solutionResponse.json()) as { ticket: { status: string } };
    expect(solutionBody).toMatchObject({
      ticket: { status: "RESOLVED" },
    });

    const followUpResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ body: "Confirming the device reconnects." }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const followUp = (await followUpResponse.json()) as { comment: { id: string } };
    expect(followUpResponse.status).toBe(201);

    const replaceResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: followUp.comment.id }),
    });
    expect(replaceResponse.status).toBe(200);
    // SAFETY: Ticket solution replacement returns updated ticket status.
    const replaceBody = (await replaceResponse.json()) as { ticket: { status: string } };
    expect(replaceBody).toMatchObject({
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
    const protectedDeleteResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${followUp.comment.id}`,
      { method: "DELETE", headers: { origin, cookie: observerCookie } },
    );
    expect(protectedDeleteResponse.status).toBe(409);

    const clearResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "DELETE",
      headers: { origin, cookie: authorCookie },
    });
    expect(clearResponse.status).toBe(200);
    // SAFETY: Clear ticket solution endpoint returns updated ticket status.
    const clearBody = (await clearResponse.json()) as { ticket: { status: string } };
    expect(clearBody).toMatchObject({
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
    // SAFETY: Ticket detail endpoint returns ticket with comments and status.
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
  test("covers malformed discussion requests and missing lifecycle targets", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "discussion-errors");
    const authorCookie = cookieFrom(await signUp("discussion-errors-author@junia.com"));
    const observerCookie = cookieFrom(await signUp("discussion-errors-observer@junia.com"));
    const ticketResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({
        title: "Discussion errors",
        body: "A ticket.",
        categorySlug: "discussion-errors",
      }),
    });
    // SAFETY: Ticket creation endpoint returns created ticket.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const ticketId = ticketBody.ticket.id;
    const invalidCommentId = await app.request("/api/tickets/not-a-uuid/comments", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "Comment" }),
    });
    const malformedComment = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: "{",
    });
    const missingTicketComment = await app.request(
      "/api/tickets/00000000-0000-4000-8000-000000000099/comments",
      {
        method: "POST",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ body: "Missing ticket" }),
      },
    );
    const commentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "Original comment" }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const commentBody = (await commentResponse.json()) as { comment: { id: string } };
    const duplicateComment = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "Original comment" }),
    });
    const invalidMutationId = await app.request(`/api/tickets/${ticketId}/comments/not-a-uuid`, {
      method: "PATCH",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ body: "Changed" }),
    });
    const malformedMutation = await app.request(
      `/api/tickets/${ticketId}/comments/${commentBody.comment.id}`,
      { method: "PATCH", headers: { ...headers, cookie: authorCookie }, body: "{" },
    );
    const missingMutation = await app.request(
      `/api/tickets/${ticketId}/comments/00000000-0000-4000-8000-000000000099`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ body: "Changed" }),
      },
    );
    const forbiddenDelete = await app.request(
      `/api/tickets/${ticketId}/comments/${commentBody.comment.id}`,
      { method: "DELETE", headers: { origin, cookie: observerCookie } },
    );
    const missingDelete = await app.request(
      `/api/tickets/${ticketId}/comments/00000000-0000-4000-8000-000000000099`,
      { method: "DELETE", headers: { origin, cookie: authorCookie } },
    );
    const invalidSolutionId = await app.request("/api/tickets/not-a-uuid/solution", {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: commentBody.comment.id }),
    });
    const malformedSolution = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: "{",
    });
    const forbiddenSolution = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ commentId: commentBody.comment.id }),
    });
    const missingSolution = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: authorCookie },
      body: JSON.stringify({ commentId: "00000000-0000-4000-8000-000000000099" }),
    });
    const missingTicketSolution = await app.request(
      "/api/tickets/00000000-0000-4000-8000-000000000099/solution",
      {
        method: "POST",
        headers: { ...headers, cookie: authorCookie },
        body: JSON.stringify({ commentId: commentBody.comment.id }),
      },
    );
    const invalidClearId = await app.request("/api/tickets/not-a-uuid/solution", {
      method: "DELETE",
      headers: { origin, cookie: authorCookie },
    });
    const forbiddenClear = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "DELETE",
      headers: { origin, cookie: observerCookie },
    });
    const missingTicketClear = await app.request(
      "/api/tickets/00000000-0000-4000-8000-000000000099/solution",
      { method: "DELETE", headers: { origin, cookie: authorCookie } },
    );
    const invalidStatusId = await app.request("/api/tickets/not-a-uuid/status", {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    const forbiddenStatus = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: observerCookie },
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    const malformedStatus = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: "{",
    });
    const unchangedStatus = await app.request(`/api/tickets/${ticketId}/status`, {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ status: "OPEN" }),
    });
    const missingStatus = await app.request(
      "/api/tickets/00000000-0000-4000-8000-000000000099/status",
      {
        method: "POST",
        headers: { ...headers, cookie: adminCookie },
        body: JSON.stringify({ status: "IN_PROGRESS" }),
      },
    );
    const invalidHistoryId = await app.request("/api/tickets/not-a-uuid/status-history", {
      headers: { origin, cookie: adminCookie },
    });
    const missingHistory = await app.request(
      "/api/tickets/00000000-0000-4000-8000-000000000099/status-history",
      { headers: { origin, cookie: adminCookie } },
    );

    expect(invalidCommentId.status).toBe(400);
    expect(malformedComment.status).toBe(400);
    expect(missingTicketComment.status).toBe(404);
    expect(commentResponse.status).toBe(201);
    expect(duplicateComment.status).toBe(409);
    expect(invalidMutationId.status).toBe(400);
    expect(malformedMutation.status).toBe(400);
    expect(missingMutation.status).toBe(404);
    expect(forbiddenDelete.status).toBe(403);
    expect(missingDelete.status).toBe(404);
    expect(invalidSolutionId.status).toBe(400);
    expect(malformedSolution.status).toBe(400);
    expect(forbiddenSolution.status).toBe(403);
    expect(missingSolution.status).toBe(404);
    expect(missingTicketSolution.status).toBe(404);
    expect(invalidClearId.status).toBe(400);
    expect(forbiddenClear.status).toBe(403);
    expect(missingTicketClear.status).toBe(404);
    expect(invalidStatusId.status).toBe(400);
    expect(forbiddenStatus.status).toBe(403);
    expect(malformedStatus.status).toBe(400);
    expect(unchangedStatus.status).toBe(409);
    expect(missingStatus.status).toBe(404);
    expect(invalidHistoryId.status).toBe(400);
    expect(missingHistory.status).toBe(404);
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
    // SAFETY: Ticket creation endpoint returns created ticket.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const unsafeCommentResponse = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments`,
      {
        method: "POST",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ body: "![external image](https://evil.example/x.png)" }),
      },
    );
    const missingImageResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Missing image reference",
        body: "![missing](attachment://00000000-0000-4000-8000-000000000099)",
        categorySlug: "networking",
      }),
    });
    const sixImages = Array.from(
      { length: 6 },
      (_, index) =>
        `![image-${index}](attachment://00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")})`,
    ).join("\n");
    const tooManyImagesResponse = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Too many images",
        body: sixImages,
        categorySlug: "networking",
      }),
    });
    const commentCreatedRes = await app.request(`/api/tickets/${ticketBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "Editable comment" }),
    });
    // SAFETY: Comment creation endpoint returns created comment.
    const commentBody = (await commentCreatedRes.json()) as { comment: { id: string } };
    const invalidUpdateImage = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments/${commentBody.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({
          body: "![missing](attachment://00000000-0000-4000-8000-000000000098)",
        }),
      },
    );
    const sixUpdateImages = Array.from(
      { length: 6 },
      (_, index) =>
        `![image-${index}](attachment://00000000-0000-4000-8000-${String(index + 20).padStart(12, "0")})`,
    ).join("\n");
    const tooManyUpdateImages = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments/${commentBody.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ body: sixUpdateImages }),
      },
    );
    const invalidDeleteId = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments/not-a-uuid`,
      { method: "DELETE", headers: { origin, cookie: studentCookie } },
    );
    const tooManyCommentImages = await app.request(
      `/api/tickets/${ticketBody.ticket.id}/comments`,
      {
        method: "POST",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ body: sixImages }),
      },
    );
    const missingCommentImage = await app.request(`/api/tickets/${ticketBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        body: "![missing](attachment://00000000-0000-4000-8000-000000000097)",
      }),
    });

    expect(ticketResponse.status).toBe(201);
    expect(unsafeCommentResponse.status).toBe(400);
    expect(missingImageResponse.status).toBe(400);
    expect(tooManyImagesResponse.status).toBe(400);
    expect(invalidUpdateImage.status).toBe(400);
    expect(tooManyUpdateImages.status).toBe(400);
    expect(invalidDeleteId.status).toBe(400);
    expect(tooManyCommentImages.status).toBe(400);
    expect(missingCommentImage.status).toBe(400);
  });
});
