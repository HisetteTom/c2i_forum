import app from "../../app";
import { z } from "zod";
import { clearSolution, setSolution } from "../../ticket-discussion-service";
import { solutionSchema } from "../../schemas";

app.post("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = solutionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_SOLUTION", message: "A valid Comment is required" } },
      400,
    );
  }

  const session = c.get("forumSession");
  const result = await setSolution({
    ticketId,
    commentId: parsed.data.commentId,
    authorId: session.user.id,
  });
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Ticket ownership required" } }, 403);
  }
  if (result.kind === "inactive") {
    return c.json(
      { error: { code: "SOLUTION_NOT_ALLOWED", message: "Ticket is not active" } },
      409,
    );
  }
  if (result.kind === "comment-not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "comment-redacted") {
    return c.json(
      { error: { code: "SOLUTION_UPDATE_FAILED", message: "Solution could not be recorded" } },
      500,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_UPDATE_FAILED", message: "Solution could not be recorded" } },
      500,
    );
  }

  return c.json({ ticket: result.ticket });
});

app.delete("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  const result = await clearSolution({ ticketId, authorId: session.user.id });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Ticket ownership required" } }, 403);
  }
  if (result.kind === "inactive") {
    return c.json(
      { error: { code: "SOLUTION_NOT_ALLOWED", message: "Ticket is not active" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_CLEAR_FAILED", message: "Solution could not be cleared" } },
      500,
    );
  }
  return c.json({ ticket: result.ticket });
});
