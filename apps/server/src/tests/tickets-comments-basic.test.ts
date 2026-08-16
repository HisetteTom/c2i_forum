import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { headers, origin, signUp, cookieFrom } from "./test-utils";
import { createStaffCookie, createCategory } from "./ticket-fixtures";
import { resetDatabase } from "./test-utils";

beforeEach(resetDatabase);
describe("ticket discovery", () => {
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
    // SAFETY: Ticket creation endpoint returns created ticket with ID.
    const ticketBody = (await ticketResponse.json()) as { ticket: { id: string } };
    const ticketId = ticketBody.ticket.id;

    const studentCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "The outage started this morning." }),
    });
    // SAFETY: Comment creation endpoint returns created comment object.
    const studentCommentBody = (await studentCommentResponse.json()) as {
      comment: { id: string };
    };
    expect(studentCommentResponse.status).toBe(201);

    const staffCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: adminCookie },
      body: JSON.stringify({ body: "I am investigating the access point." }),
    });
    // SAFETY: Staff comment creation endpoint returns created comment and updated ticket.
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
    // SAFETY: Ticket solution endpoint returns updated ticket status.
    const solutionBody = (await solutionResponse.json()) as { ticket: { status: string } };
    expect(solutionBody.ticket.status).toBe("RESOLVED");

    const detailResponse = await app.request(`/api/tickets/${ticketId}`, {
      headers: { origin, cookie: studentCookie },
    });
    // SAFETY: Ticket detail endpoint returns ticket with comments and repliesCount.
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

    const setClosedSolutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ commentId: studentCommentBody.comment.id }),
    });
    const clearClosedSolutionResponse = await app.request(`/api/tickets/${ticketId}/solution`, {
      method: "DELETE",
      headers: { origin, cookie: studentCookie },
    });
    expect(setClosedSolutionResponse.status).toBe(409);
    expect(clearClosedSolutionResponse.status).toBe(409);
    const closedCommentResponse = await app.request(`/api/tickets/${ticketId}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "A follow-up after closure." }),
    });
    const closedDeleteResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${studentCommentBody.comment.id}`,
      { method: "DELETE", headers: { origin, cookie: studentCookie } },
    );
    const closedEditResponse = await app.request(
      `/api/tickets/${ticketId}/comments/${studentCommentBody.comment.id}`,
      {
        method: "PATCH",
        headers: { ...headers, cookie: studentCookie },
        body: JSON.stringify({ body: "Cannot edit closed discussion." }),
      },
    );
    expect(closedCommentResponse.status).toBe(409);
    expect(closedEditResponse.status).toBe(409);
    expect(closedDeleteResponse.status).toBe(409);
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
    // SAFETY: Ticket creation endpoint returns created ticket with ID.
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
    // SAFETY: Status history endpoint returns history array.
    const historyBody = (await historyResponse.json()) as {
      history: Array<{ fromStatus: string | null; toStatus: string }>;
    };
    expect(historyResponse.status).toBe(200);
    expect(historyBody.history).toEqual([
      expect.objectContaining({ fromStatus: "OPEN", toStatus: "IN_PROGRESS" }),
    ]);
  });
});
