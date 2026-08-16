import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { notification } from "@c2i_forum/db/schema/notification";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import {
  attachImagesToComment,
  validateOwnedImageReferences,
  parseContentImageReferences,
  replaceCommentImages,
  validateCommentImageReferences,
} from "./image-service";
import { allowedStatusTransitions, shouldHoldContent } from "./schemas";
import { notificationBus } from "./notification-bus";
import type { TicketStatus } from "@c2i_forum/db/schema/ticket";

type DiscussionTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function lockTicket(tx: DiscussionTransaction, ticketId: string) {
  await tx.execute(
    sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
  );
}

export type CreateCommentInput = {
  ticketId: string;
  authorId: string;
  authorRole: string;
  body: string;
};

export async function createComment(input: CreateCommentInput) {
  const duplicate = await db.query.comment.findFirst({
    where: and(
      eq(comment.ticketId, input.ticketId),
      eq(comment.authorId, input.authorId),
      eq(comment.body, input.body),
      gt(comment.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
    ),
  });
  if (duplicate) return { kind: "duplicate" as const };

  const imageReferences = parseContentImageReferences(input.body, "Comment");
  if (imageReferences.kind === "invalid") {
    return { kind: "invalid-image-reference" as const, message: imageReferences.message };
  }
  if (imageReferences.kind === "limit-exceeded") {
    return { kind: "image-limit-exceeded" as const, message: imageReferences.message };
  }

  const isHeld = shouldHoldContent(input.body);
  const imageReferenceError = await validateOwnedImageReferences(
    imageReferences.ids,
    input.authorId,
  );
  if (imageReferenceError) {
    return { kind: "invalid-image-reference" as const, message: imageReferenceError };
  }

  const isStaff = input.authorRole === "ADMIN" || input.authorRole === "TECHNICIAN";
  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [current] = await tx
      .select({
        id: ticket.id,
        status: ticket.status,
        authorId: ticket.authorId,
        moderationStatus: ticket.moderationStatus,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, input.ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    const canViewPending =
      current.moderationStatus === "APPROVED" ||
      current.authorId === input.authorId ||
      input.authorRole === "ADMIN";
    if (!canViewPending) return { kind: "not-found" as const };
    if (current.status === "CLOSED") return { kind: "closed" as const };

    const [created] = await tx
      .insert(comment)
      .values({
        ticketId: input.ticketId,
        authorId: input.authorId,
        body: input.body,
        moderationStatus: isHeld ? "PENDING" : "APPROVED",
        moderationMessage: isHeld ? "Content is pending moderation review." : null,
      })
      .returning();
    if (!created) return { kind: "failed" as const };

    await attachImagesToComment(tx, {
      ids: imageReferences.ids,
      commentId: created.id,
      uploaderId: input.authorId,
      isVisible: !isHeld,
    });
    if (isHeld) {
      await tx.insert(moderationAudit).values({
        targetType: "COMMENT",
        targetId: created.id,
        action: "HELD",
        source: "HELD",
        actorId: input.authorId,
        reason: "Automated policy review",
      });
    }

    const now = new Date();
    const nextStatus =
      current.status === "OPEN" && isStaff && !isHeld ? "IN_PROGRESS" : current.status;
    await tx
      .update(ticket)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(ticket.id, input.ticketId));
    if (current.authorId !== input.authorId && !isHeld) {
      const [inserted] = await tx
        .insert(notification)
        .values({
          recipientId: current.authorId,
          ticketId: input.ticketId,
          type: "TICKET_COMMENTED",
          message: "A new comment was added to your ticket.",
        })
        .returning();
      if (inserted) {
        notificationBus.emitNotification(inserted);
      }
    }
    if (nextStatus !== current.status) {
      await tx.insert(ticketStatusHistory).values({
        ticketId: input.ticketId,
        fromStatus: current.status,
        toStatus: nextStatus,
        changedById: input.authorId,
      });
    }
    return { kind: "created" as const, comment: created, status: nextStatus };
  });
}

export async function updateComment(input: {
  ticketId: string;
  commentId: string;
  authorId: string;
  body: string;
}) {
  const imageReferences = parseContentImageReferences(input.body, "Comment");
  if (imageReferences.kind === "invalid") {
    return { kind: "invalid-image-reference" as const, message: imageReferences.message };
  }
  if (imageReferences.kind === "limit-exceeded") {
    return { kind: "image-limit-exceeded" as const, message: imageReferences.message };
  }
  const imageReferenceError = await validateCommentImageReferences(
    imageReferences.ids,
    input.authorId,
    input.commentId,
  );
  if (imageReferenceError) {
    return { kind: "invalid-image-reference" as const, message: imageReferenceError };
  }

  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [[currentTicket], [currentComment]] = await Promise.all([
      tx
        .select({ status: ticket.status, isVisible: ticket.isVisible })
        .from(ticket)
        .where(eq(ticket.id, input.ticketId))
        .limit(1),
      tx
        .select()
        .from(comment)
        .where(and(eq(comment.id, input.commentId), eq(comment.ticketId, input.ticketId)))
        .limit(1),
    ]);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== input.authorId) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };

    await replaceCommentImages(tx, {
      ids: imageReferences.ids,
      commentId: input.commentId,
      uploaderId: input.authorId,
    });
    const [updated] = await tx
      .update(comment)
      .set({ body: input.body })
      .where(eq(comment.id, input.commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, input.ticketId));
    return updated ? { kind: "updated" as const, comment: updated } : { kind: "failed" as const };
  });
}

export async function deleteComment(input: {
  ticketId: string;
  commentId: string;
  authorId: string;
}) {
  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [[currentTicket], [currentComment]] = await Promise.all([
      tx
        .select({ status: ticket.status, isVisible: ticket.isVisible })
        .from(ticket)
        .where(eq(ticket.id, input.ticketId))
        .limit(1),
      tx
        .select()
        .from(comment)
        .where(and(eq(comment.id, input.commentId), eq(comment.ticketId, input.ticketId)))
        .limit(1),
    ]);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== input.authorId) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };

    const [redacted] = await tx
      .update(comment)
      .set({ body: "[REDACTED]", isRedacted: true })
      .where(eq(comment.id, input.commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, input.ticketId));
    return redacted ? { kind: "deleted" as const, comment: redacted } : { kind: "failed" as const };
  });
}

export async function setSolution(input: {
  ticketId: string;
  commentId: string;
  authorId: string;
}) {
  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, input.ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== input.authorId) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") return { kind: "inactive" as const };

    const [target] = await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, input.commentId), eq(comment.ticketId, input.ticketId)))
      .limit(1);
    if (!target) return { kind: "comment-not-found" as const };
    if (target.isRedacted) return { kind: "comment-redacted" as const };
    if (current.status === "RESOLVED") {
      const [activeSolution] = await tx
        .select({ id: comment.id })
        .from(comment)
        .where(and(eq(comment.ticketId, input.ticketId), eq(comment.isSolution, true)))
        .limit(1);
      if (!activeSolution) return { kind: "inactive" as const };
    } else if (current.status !== "OPEN" && current.status !== "IN_PROGRESS") {
      return { kind: "inactive" as const };
    }

    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, input.ticketId), eq(comment.isSolution, true)));
    const [[solution], [updatedTicket]] = await Promise.all([
      tx
        .update(comment)
        .set({ isSolution: true, updatedAt: now })
        .where(eq(comment.id, target.id))
        .returning(),
      tx
        .update(ticket)
        .set({ status: "RESOLVED", updatedAt: now })
        .where(and(eq(ticket.id, input.ticketId), eq(ticket.status, current.status)))
        .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt }),
    ]);
    if (!solution || !updatedTicket) return { kind: "failed" as const };
    if (current.status !== "RESOLVED") {
      await tx.insert(ticketStatusHistory).values({
        ticketId: input.ticketId,
        fromStatus: current.status,
        toStatus: "RESOLVED",
        changedById: input.authorId,
      });
    }
    return { kind: "updated" as const, ticket: updatedTicket };
  });
}

export async function changeTicketStatus(input: {
  ticketId: string;
  status: TicketStatus;
  actorId: string;
  actorRole?: string;
}) {
  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, input.ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.status === input.status) return { kind: "unchanged" as const };
    const allowedTargets: readonly TicketStatus[] = allowedStatusTransitions[current.status];
    const isAllowedTransition =
      allowedTargets.includes(input.status) ||
      (input.status === "CLOSED" && input.actorRole === "ADMIN");
    if (!isAllowedTransition) {
      return { kind: "invalid-transition" as const };
    }

    const now = new Date();
    const [updated] = await tx
      .update(ticket)
      .set({ status: input.status, updatedAt: now })
      .where(and(eq(ticket.id, input.ticketId), eq(ticket.status, current.status)))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    if (!updated) return { kind: "failed" as const };
    await tx.insert(ticketStatusHistory).values({
      ticketId: input.ticketId,
      fromStatus: current.status,
      toStatus: input.status,
      changedById: input.actorId,
    });
    if (current.authorId !== input.actorId) {
      const [inserted] = await tx
        .insert(notification)
        .values({
          recipientId: current.authorId,
          ticketId: input.ticketId,
          type: "TICKET_STATUS_CHANGED",
          message: `Your ticket status changed to ${input.status}.`,
        })
        .returning();
      if (inserted) {
        notificationBus.emitNotification(inserted);
      }
    }
    return { kind: "updated" as const, ticket: updated };
  });
}

export async function getTicketStatusHistory(ticketId: string) {
  const [currentTicket] = await db
    .select({ id: ticket.id })
    .from(ticket)
    .where(eq(ticket.id, ticketId))
    .limit(1);
  if (!currentTicket) return { kind: "not-found" as const };

  const rows = await db
    .select({
      id: ticketStatusHistory.id,
      fromStatus: ticketStatusHistory.fromStatus,
      toStatus: ticketStatusHistory.toStatus,
      createdAt: ticketStatusHistory.createdAt,
      changedBy: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    })
    .from(ticketStatusHistory)
    .innerJoin(user, eq(ticketStatusHistory.changedById, user.id))
    .where(eq(ticketStatusHistory.ticketId, ticketId))
    .orderBy(asc(ticketStatusHistory.createdAt), asc(ticketStatusHistory.id));
  return { kind: "found" as const, history: rows };
}

export async function clearSolution(input: { ticketId: string; authorId: string }) {
  return db.transaction(async (tx) => {
    await lockTicket(tx, input.ticketId);
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, input.ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== input.authorId) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") return { kind: "inactive" as const };

    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, input.ticketId), eq(comment.isSolution, true)));
    const [updatedTicket] = await tx
      .update(ticket)
      .set({ updatedAt: now })
      .where(eq(ticket.id, input.ticketId))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    return updatedTicket
      ? { kind: "cleared" as const, ticket: updatedTicket }
      : { kind: "failed" as const };
  });
}
