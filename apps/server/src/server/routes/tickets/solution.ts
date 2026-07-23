import app from "../../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { solutionSchema } from "../../schemas";

app.post("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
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
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") {
      return { kind: "inactive" as const };
    }

    const [target] = await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, parsed.data.commentId), eq(comment.ticketId, ticketId)))
      .limit(1);
    if (!target) return { kind: "comment-not-found" as const };
    if (target.isRedacted) return { kind: "comment-redacted" as const };
    if (current.status === "RESOLVED") {
      const [activeSolution] = await tx
        .select({ id: comment.id })
        .from(comment)
        .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)))
        .limit(1);
      if (!activeSolution) return { kind: "inactive" as const };
    } else if (current.status !== "OPEN" && current.status !== "IN_PROGRESS") {
      return { kind: "inactive" as const };
    }

    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)));
    const [[solution], [updatedTicket]] = await Promise.all([
      tx
        .update(comment)
        .set({ isSolution: true, updatedAt: now })
        .where(eq(comment.id, target.id))
        .returning(),
      tx
        .update(ticket)
        .set({ status: "RESOLVED", updatedAt: now })
        .where(and(eq(ticket.id, ticketId), eq(ticket.status, current.status)))
        .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt }),
    ]);
    if (!solution || !updatedTicket) return { kind: "failed" as const };
    if (current.status !== "RESOLVED") {
      await tx.insert(ticketStatusHistory).values({
        ticketId,
        fromStatus: current.status,
        toStatus: "RESOLVED",
        changedById: session.user.id,
      });
    }
    return { kind: "updated" as const, ticket: updatedTicket };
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

  return c.json({ ticket: result.ticket });
});

app.delete("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") {
      return { kind: "inactive" as const };
    }
    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)));
    const [updatedTicket] = await tx
      .update(ticket)
      .set({ updatedAt: now })
      .where(eq(ticket.id, ticketId))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    return updatedTicket
      ? { kind: "cleared" as const, ticket: updatedTicket }
      : { kind: "failed" as const };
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
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_CLEAR_FAILED", message: "Solution could not be cleared" } },
      500,
    );
  }
  return c.json({ ticket: result.ticket });
});
