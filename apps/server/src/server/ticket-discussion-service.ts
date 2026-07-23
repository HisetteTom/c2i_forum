import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { and, eq, gt, sql } from "drizzle-orm";
import {
  attachImagesToComment,
  getOwnedImageReferences,
  parseContentImageReferences,
} from "./image-service";
import { shouldHoldContent } from "./schemas";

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
  const ownedImages = await getOwnedImageReferences(imageReferences.ids, input.authorId);
  if (ownedImages.error) {
    return { kind: "invalid-image-reference" as const, message: ownedImages.error };
  }

  const isStaff = input.authorRole === "ADMIN" || input.authorRole === "TECHNICIAN";
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${input.ticketId} FOR UPDATE`,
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
