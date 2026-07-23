import app from "../../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import {
  parseContentImageReferences,
  replaceCommentImages,
  validateCommentImageReferences,
} from "../../image-service";
import { commentUpdateSchema } from "../../schemas";
import { serializeComment } from "../../serializers";

app.patch("/api/tickets/:id/comments/:commentId", async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (!z.uuid().safeParse(ticketId).success || !z.uuid().safeParse(commentId).success) {
    return c.json(
      { error: { code: "INVALID_COMMENT_ID", message: "Comment identifier is invalid" } },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = commentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const imageReferences = parseContentImageReferences(parsed.data.body, "Comment");
  if (imageReferences.kind === "invalid") {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.message } },
      400,
    );
  }
  if (imageReferences.kind === "limit-exceeded") {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: imageReferences.message,
        },
      },
      400,
    );
  }
  const imageReferenceError = await validateCommentImageReferences(
    imageReferences.ids,
    session.user.id,
    commentId,
  );
  if (imageReferenceError) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferenceError } },
      400,
    );
  }
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [[currentTicket], [currentComment]] = await Promise.all([
      tx
        .select({ status: ticket.status, isVisible: ticket.isVisible })
        .from(ticket)
        .where(eq(ticket.id, ticketId))
        .limit(1),
      tx
        .select()
        .from(comment)
        .where(and(eq(comment.id, commentId), eq(comment.ticketId, ticketId)))
        .limit(1),
    ]);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };
    await replaceCommentImages(tx, {
      ids: imageReferences.ids,
      commentId,
      uploaderId: session.user.id,
    });

    const [updated] = await tx
      .update(comment)
      .set({ body: parsed.data.body, updatedAt: new Date() })
      .where(eq(comment.id, commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, ticketId));
    return updated ? { kind: "updated" as const, comment: updated } : { kind: "failed" as const };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Comment ownership required" } }, 403);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "redacted") {
    return c.json(
      { error: { code: "COMMENT_REDACTED", message: "Redacted Comments cannot be edited" } },
      409,
    );
  }
  if (result.kind === "solution-protected") {
    return c.json(
      { error: { code: "SOLUTION_PROTECTED", message: "Clear the solution before editing it" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_UPDATE_FAILED", message: "Comment could not be updated" } },
      500,
    );
  }

  return c.json({
    comment: serializeComment({
      comment: result.comment,
      author: { name: session.user.name, role: session.user.role },
      isAuthor: true,
    }),
  });
});

app.delete("/api/tickets/:id/comments/:commentId", async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (!z.uuid().safeParse(ticketId).success || !z.uuid().safeParse(commentId).success) {
    return c.json(
      { error: { code: "INVALID_COMMENT_ID", message: "Comment identifier is invalid" } },
      400,
    );
  }

  const session = c.get("forumSession");
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [[currentTicket], [currentComment]] = await Promise.all([
      tx
        .select({ status: ticket.status, isVisible: ticket.isVisible })
        .from(ticket)
        .where(eq(ticket.id, ticketId))
        .limit(1),
      tx
        .select()
        .from(comment)
        .where(and(eq(comment.id, commentId), eq(comment.ticketId, ticketId)))
        .limit(1),
    ]);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };

    const [redacted] = await tx
      .update(comment)
      .set({ body: "[REDACTED]", isRedacted: true, updatedAt: new Date() })
      .where(eq(comment.id, commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, ticketId));
    return redacted ? { kind: "deleted" as const, comment: redacted } : { kind: "failed" as const };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Comment ownership required" } }, 403);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "redacted") {
    return c.json(
      { error: { code: "COMMENT_REDACTED", message: "Redacted Comments cannot be deleted" } },
      409,
    );
  }
  if (result.kind === "solution-protected") {
    return c.json(
      { error: { code: "SOLUTION_PROTECTED", message: "Clear the solution before deleting it" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_DELETE_FAILED", message: "Comment could not be deleted" } },
      500,
    );
  }

  return c.json({
    comment: serializeComment({
      comment: result.comment,
      author: { name: session.user.name, role: session.user.role },
      isAuthor: true,
    }),
  });
});
