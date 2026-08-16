import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { moderationDecisionSchema } from "../schemas";
import { isAdminRole, serializeReport } from "../session";
import { revokeAttachedImages, setAttachedImagesVisibility } from "../image-service";
import { commentSelection, ticketSelection } from "../serializers";

import { createRoute, z } from "@hono/zod-openapi";

const getModerationQueueRoute = createRoute({
  method: "get",
  path: "/api/admin/moderation",
  tags: ["Moderation"],
  summary: "Get moderation queue (Admin only)",
  responses: {
    200: { description: "Moderation queue items" },
    403: { description: "Admin access required" },
  },
});

const getModerationAuditRoute = createRoute({
  method: "get",
  path: "/api/admin/moderation/audit",
  tags: ["Moderation"],
  summary: "Get moderation audit log (Admin only)",
  responses: {
    200: { description: "Audit log entries" },
    403: { description: "Admin access required" },
  },
});

const postModerationDecisionRoute = createRoute({
  method: "post",
  path: "/api/admin/moderation/{targetType}/{id}/decision",
  tags: ["Moderation"],
  summary: "Submit moderation decision (Admin only)",
  request: {
    params: z.object({
      targetType: z.string(),
      id: z.string(),
    }),
  },
  responses: {
    200: { description: "Moderation decision applied" },
    400: { description: "Invalid target or decision payload" },
    403: { description: "Admin access required" },
    404: { description: "Moderation target not found" },
  },
});

app.openapi(getModerationQueueRoute, async (c) => {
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
  const ticketIds = openReports.flatMap((record) =>
    record.report.ticketId ? [record.report.ticketId] : [],
  );
  const commentIds = openReports.flatMap((record) =>
    record.report.commentId ? [record.report.commentId] : [],
  );
  const [reportTickets, reportComments] = await Promise.all([
    ticketIds.length > 0
      ? db
          .select({ id: ticket.id, title: ticket.title, body: ticket.body })
          .from(ticket)
          .where(inArray(ticket.id, ticketIds))
      : Promise.resolve([]),
    commentIds.length > 0
      ? db
          .select({ id: comment.id, body: comment.body })
          .from(comment)
          .where(inArray(comment.id, commentIds))
      : Promise.resolve([]),
  ]);
  const ticketPreviewById = new Map(
    reportTickets.map(({ id, title, body }) => [id, { title, body }]),
  );
  const commentPreviewById = new Map(reportComments.map(({ id, body }) => [id, { body }]));
  const reports = openReports.map((record) => ({
    id: record.report.id,
    source: "REPORT" as const,
    createdAt: record.report.createdAt,
    target: serializeReport(record).target,
    targetPreview: record.report.ticketId
      ? (ticketPreviewById.get(record.report.ticketId) ?? null)
      : (commentPreviewById.get(record.report.commentId!) ?? null),
    author: record.reporter,
    report: {
      reason: record.report.reason,
      detail: record.report.detail,
      reporter: record.reporter,
    },
  }));
  const held = [
    ...pendingTickets.map((record) => ({
      id: `held:${record.ticket.id}`,
      source: "HELD" as const,
      createdAt: record.ticket.createdAt,
      target: { type: "TICKET" as const, id: record.ticket.id },
      targetPreview: { title: record.ticket.title, body: record.ticket.body },
      author: record.author,
      report: null,
    })),
    ...pendingComments.map((record) => ({
      id: `held:${record.comment.id}`,
      source: "HELD" as const,
      createdAt: record.comment.createdAt,
      target: { type: "COMMENT" as const, id: record.comment.id },
      targetPreview: { body: record.comment.body },
      author: record.author,
      report: null,
    })),
  ];
  const items = [...held, ...reports].sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
  );
  return c.json({
    items,
  });
});

app.openapi(getModerationAuditRoute, async (c) => {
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

app.openapi(postModerationDecisionRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const targetType = c.req.param("targetType").toUpperCase();
  const targetId = c.req.param("id");
  if (!["TICKET", "COMMENT"].includes(targetType) || !z.uuid().safeParse(targetId).success) {
    return c.json(
      { error: { code: "INVALID_MODERATION_TARGET", message: "Moderation target is invalid" } },
      400,
    );
  }
  const parsed = moderationDecisionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_MODERATION_DECISION", message: "Moderation decision is invalid" } },
      400,
    );
  }
  const decision = parsed.data.decision;
  const isApproved = decision === "APPROVED";
  const isRedacted = decision === "REDACTED";
  const action = decision;
  if (decision === "DELETED") {
    await revokeAttachedImages(targetType === "TICKET" ? "ticketId" : "commentId", targetId);
  }
  const result = await db.transaction(async (tx) => {
    if (targetType === "TICKET") {
      if (decision === "DELETED") {
        const [deleted] = await tx
          .delete(ticket)
          .where(and(eq(ticket.id, targetId), eq(ticket.moderationStatus, "PENDING")))
          .returning({ id: ticket.id });
        if (!deleted) return null;
        await tx.insert(moderationAudit).values({
          targetType: "TICKET",
          targetId,
          action,
          source: "HELD",
          actorId: session.user.id,
          reason: parsed.data.reason ?? null,
        });
        return { type: "TICKET" as const, deleted: true };
      }
      const ticketUpdateData: Partial<typeof ticket.$inferInsert> = {
        moderationStatus: "APPROVED",
        moderationMessage: null,
        isVisible: true,
      };
      if (isRedacted) {
        ticketUpdateData.title = "[REDACTED]";
        ticketUpdateData.body = "[REDACTED]";
      }
      const [updated] = await tx
        .update(ticket)
        .set(ticketUpdateData)
        .where(and(eq(ticket.id, targetId), eq(ticket.moderationStatus, "PENDING")))
        .returning();
      if (!updated) return null;
      await setAttachedImagesVisibility(tx, "ticketId", targetId, isApproved);
      await tx.insert(moderationAudit).values({
        targetType: "TICKET",
        targetId,
        action,
        source: "HELD",
        actorId: session.user.id,
        reason: parsed.data.reason ?? null,
      });
      return { type: "TICKET" as const, updated };
    }
    if (decision === "DELETED") {
      const [deleted] = await tx
        .delete(comment)
        .where(and(eq(comment.id, targetId), eq(comment.moderationStatus, "PENDING")))
        .returning({ id: comment.id });
      if (!deleted) return null;
      await tx.insert(moderationAudit).values({
        targetType: "COMMENT",
        targetId,
        action,
        source: "HELD",
        actorId: session.user.id,
        reason: parsed.data.reason ?? null,
      });
      return { type: "COMMENT" as const, deleted: true };
    }
    const commentUpdateData: Partial<typeof comment.$inferInsert> = {
      moderationStatus: "APPROVED",
      moderationMessage: null,
      isRedacted,
    };
    if (isRedacted) {
      commentUpdateData.body = "[REDACTED]";
    }
    const [updated] = await tx
      .update(comment)
      .set(commentUpdateData)
      .where(and(eq(comment.id, targetId), eq(comment.moderationStatus, "PENDING")))
      .returning();
    if (!updated) return null;
    await setAttachedImagesVisibility(tx, "commentId", targetId, isApproved);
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
      source: "HELD",
      actorId: session.user.id,
      reason: parsed.data.reason ?? null,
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
  if (!isApproved && decision !== "DELETED") {
    await revokeAttachedImages(targetType === "TICKET" ? "ticketId" : "commentId", targetId);
  }
  return c.json({ decision, target: { type: result.type, id: targetId } });
});
