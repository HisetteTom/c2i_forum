import app from "../../app";
import { db } from "@c2i_forum/db";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { comment } from "@c2i_forum/db/schema/comment";
import { image } from "@c2i_forum/db/schema/image";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getOwnedImageReferences } from "../../image-service";
import { commentCreateSchema, shouldHoldContent } from "../../schemas";
import { extractImageReferences, MAX_IMAGES_PER_CONTENT } from "../../../images";
import { serializeComment } from "../../serializers";

app.post("/api/tickets/:id/comments", async (c) => {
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
  const parsed = commentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const duplicate = await db.query.comment.findFirst({
    where: and(
      eq(comment.ticketId, ticketId),
      eq(comment.authorId, session.user.id),
      eq(comment.body, parsed.data.body),
      gt(comment.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
    ),
  });
  if (duplicate) {
    return c.json(
      { error: { code: "DUPLICATE_SUBMISSION", message: "Duplicate submission detected" } },
      409,
    );
  }
  const imageReferences = extractImageReferences(parsed.data.body);
  if (imageReferences.error) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.error } },
      400,
    );
  }
  if (imageReferences.ids.length > MAX_IMAGES_PER_CONTENT) {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: "A Comment may contain at most five Images",
        },
      },
      400,
    );
  }
  const isHeld = shouldHoldContent(parsed.data.body);
  const ownedImages = await getOwnedImageReferences(
    imageReferences.ids,
    c.get("forumSession").user.id,
  );
  if (ownedImages.error) {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: ownedImages.error } }, 400);
  }
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        status: ticket.status,
        authorId: ticket.authorId,
        moderationStatus: ticket.moderationStatus,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    const canViewPending =
      current.moderationStatus === "APPROVED" ||
      current.authorId === session.user.id ||
      session.user.role === "ADMIN";
    if (!canViewPending) return { kind: "not-found" as const };
    if (current.status === "CLOSED") return { kind: "closed" as const };

    const [created] = await tx
      .insert(comment)
      .values({
        ticketId,
        authorId: session.user.id,
        body: parsed.data.body,
        moderationStatus: isHeld ? "PENDING" : "APPROVED",
        moderationMessage: isHeld ? "Content is pending moderation review." : null,
      })
      .returning();
    if (!created) return { kind: "failed" as const };
    if (imageReferences.ids.length > 0) {
      await tx
        .update(image)
        .set({
          commentId: created.id,
          isVisible: !isHeld,
          status: "ATTACHED",
          attachedAt: new Date(),
        })
        .where(
          and(
            inArray(image.id, imageReferences.ids),
            eq(image.uploaderId, session.user.id),
            isNull(image.ticketId),
            isNull(image.commentId),
          ),
        );
    }
    if (isHeld) {
      await tx.insert(moderationAudit).values({
        targetType: "COMMENT",
        targetId: created.id,
        action: "HELD",
        actorId: session.user.id,
        reason: "Automated policy review",
      });
    }

    const now = new Date();
    const nextStatus =
      current.status === "OPEN" && isStaff && !isHeld ? "IN_PROGRESS" : current.status;
    await tx
      .update(ticket)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(ticket.id, ticketId));
    if (nextStatus !== current.status) {
      await tx.insert(ticketStatusHistory).values({
        ticketId,
        fromStatus: current.status,
        toStatus: nextStatus,
        changedById: session.user.id,
      });
    }
    return { kind: "created" as const, comment: created, status: nextStatus };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_CREATE_FAILED", message: "Comment could not be created" } },
      500,
    );
  }

  return c.json(
    {
      comment: serializeComment({
        comment: result.comment,
        author: { name: session.user.name, role: session.user.role },
        isAuthor: true,
      }),
      ticket: { id: ticketId, status: result.status },
    },
    201,
  );
});
