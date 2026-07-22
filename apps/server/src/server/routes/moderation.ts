import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { image } from "@c2i_forum/db/schema/image";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { moderationDecisionSchema } from "../schemas";
import { isAdminRole, serializeReport } from "../session";
import {
  commentSelection,
  revokeAttachedImages,
  serializeComment,
  serializeTicket,
  ticketSelection,
} from "../serializers";

app.get("/api/admin/moderation", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const [pendingTickets, pendingComments, openReports] = await Promise.all([
    db
      .select(ticketSelection)
      .from(ticket)
      .innerJoin(user, eq(ticket.authorId, user.id))
      .innerJoin(category, eq(ticket.categoryId, category.id))
      .where(eq(ticket.moderationStatus, "PENDING"))
      .orderBy(asc(ticket.createdAt), asc(ticket.id)),
    db
      .select(commentSelection)
      .from(comment)
      .innerJoin(user, eq(comment.authorId, user.id))
      .where(eq(comment.moderationStatus, "PENDING"))
      .orderBy(asc(comment.createdAt), asc(comment.id)),
    db
      .select({
        report,
        reporter: { name: user.name, role: user.role },
      })
      .from(report)
      .innerJoin(user, eq(report.reporterId, user.id))
      .where(eq(report.status, "OPEN"))
      .orderBy(asc(report.createdAt), asc(report.id)),
  ]);
  const reports = await Promise.all(
    openReports.map(async (record) => {
      const targetPreview = record.report.ticketId
        ? await db
            .select({ title: ticket.title, body: ticket.body })
            .from(ticket)
            .where(eq(ticket.id, record.report.ticketId))
            .then((rows) => rows[0] ?? null)
        : await db
            .select({ body: comment.body })
            .from(comment)
            .where(eq(comment.id, record.report.commentId!))
            .then((rows) => rows[0] ?? null);
      return { ...serializeReport(record), targetPreview };
    }),
  );
  return c.json({
    tickets: pendingTickets.map((record) => serializeTicket(record)),
    comments: pendingComments.map((record) =>
      serializeComment({ ...record, isAuthor: record.comment.authorId === session.user.id }),
    ),
    reports,
  });
});

app.get("/api/admin/moderation/audit", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const rows = await db
    .select({
      audit: moderationAudit,
      actor: { id: user.id, name: user.name, role: user.role },
    })
    .from(moderationAudit)
    .innerJoin(user, eq(moderationAudit.actorId, user.id))
    .orderBy(desc(moderationAudit.createdAt), desc(moderationAudit.id))
    .limit(200);
  return c.json({
    audit: rows.map(({ audit, actor }) => ({
      ...audit,
      actor,
    })),
  });
});

app.post("/api/admin/moderation/:targetType/:id/decision", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const targetType = c.req.param("targetType").toUpperCase();
  const targetId = c.req.param("id");
  if (
    !["TICKET", "COMMENT"].includes(targetType) ||
    !z.string().uuid().safeParse(targetId).success
  ) {
    return c.json(
      { error: { code: "INVALID_MODERATION_TARGET", message: "Moderation target is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = moderationDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_MODERATION_DECISION", message: "Moderation decision is invalid" } },
      400,
    );
  }
  const decision = parsed.data.decision;
  const isApproved = decision === "APPROVED";
  const status =
    decision === "APPROVED" ? "APPROVED" : decision === "REJECTED" ? "REJECTED" : "REMOVED";
  const action =
    decision === "APPROVED"
      ? "APPROVED"
      : decision === "REJECTED"
        ? "REJECTED"
        : targetType === "TICKET"
          ? "SOFT_HIDDEN"
          : "SOFT_REMOVED";
  const moderationMessage =
    decision === "REJECTED" ? "Content was rejected by moderation policy." : null;
  const result = await db.transaction(async (tx) => {
    if (targetType === "TICKET") {
      const [updated] = await tx
        .update(ticket)
        .set({
          moderationStatus: status,
          moderationMessage,
          isVisible: isApproved,
          updatedAt: new Date(),
        })
        .where(and(eq(ticket.id, targetId), eq(ticket.moderationStatus, "PENDING")))
        .returning();
      if (!updated) return null;
      await tx.update(image).set({ isVisible: isApproved }).where(eq(image.ticketId, targetId));
      await tx.insert(moderationAudit).values({
        targetType: "TICKET",
        targetId,
        action,
        actorId: session.user.id,
        reason: parsed.data.reason ?? moderationMessage,
      });
      return { type: "TICKET" as const, updated };
    }
    const [updated] = await tx
      .update(comment)
      .set({
        moderationStatus: status,
        moderationMessage,
        isRedacted: decision === "REMOVED",
        updatedAt: new Date(),
      })
      .where(and(eq(comment.id, targetId), eq(comment.moderationStatus, "PENDING")))
      .returning();
    if (!updated) return null;
    await tx.update(image).set({ isVisible: isApproved }).where(eq(image.commentId, targetId));
    await tx
      .update(ticket)
      .set({ updatedAt: new Date() })
      .where(
        eq(
          ticket.id,
          sql`(SELECT ${comment.ticketId} FROM ${comment} WHERE ${comment.id} = ${targetId})`,
        ),
      );
    await tx.insert(moderationAudit).values({
      targetType: "COMMENT",
      targetId,
      action,
      actorId: session.user.id,
      reason: parsed.data.reason ?? moderationMessage,
    });
    return { type: "COMMENT" as const, updated };
  });
  if (!result) {
    return c.json(
      {
        error: { code: "MODERATION_TARGET_NOT_FOUND", message: "Moderation target was not found" },
      },
      404,
    );
  }
  if (!isApproved) {
    await revokeAttachedImages(targetType === "TICKET" ? "ticketId" : "commentId", targetId);
  }
  return c.json({ decision, target: { type: result.type, id: targetId } });
});
