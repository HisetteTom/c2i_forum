import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { image } from "@c2i_forum/db/schema/image";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { reportResolutionSchema } from "../schemas";
import { isAdminRole } from "../session";
import { revokeAttachedImages } from "../serializers";

app.patch("/api/admin/reports/:id", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const reportId = c.req.param("id");
  if (!z.string().uuid().safeParse(reportId).success) {
    return c.json(
      { error: { code: "INVALID_REPORT_ID", message: "Report identifier is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = reportResolutionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_REPORT_RESOLUTION", message: "Report resolution is invalid" } },
      400,
    );
  }
  const existing = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  if (!existing) {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }
  const shouldModerateTarget = parsed.data.decision !== "REJECTED";
  const moderationStatus = parsed.data.decision === "APPROVED" ? "APPROVED" : "REMOVED";
  const result = await db.transaction(async (tx) => {
    if (shouldModerateTarget && existing.ticketId) {
      await tx
        .update(ticket)
        .set({
          moderationStatus,
          moderationMessage: null,
          isVisible: parsed.data.decision === "APPROVED",
          updatedAt: new Date(),
        })
        .where(eq(ticket.id, existing.ticketId));
      await tx
        .update(image)
        .set({ isVisible: parsed.data.decision === "APPROVED" })
        .where(eq(image.ticketId, existing.ticketId));
    } else if (shouldModerateTarget && existing.commentId) {
      await tx
        .update(comment)
        .set({
          moderationStatus,
          moderationMessage: null,
          isRedacted: parsed.data.decision === "REMOVED",
          updatedAt: new Date(),
        })
        .where(eq(comment.id, existing.commentId));
      await tx
        .update(ticket)
        .set({ updatedAt: new Date() })
        .where(
          eq(
            ticket.id,
            sql`(SELECT ${comment.ticketId} FROM ${comment} WHERE ${comment.id} = ${existing.commentId})`,
          ),
        );
      await tx
        .update(image)
        .set({ isVisible: parsed.data.decision === "APPROVED" })
        .where(eq(image.commentId, existing.commentId));
    }
    const [updated] = await tx
      .update(report)
      .set({
        status: parsed.data.decision === "REJECTED" ? "REJECTED" : "RESOLVED",
        resolution: parsed.data.reason ?? parsed.data.decision,
        resolvedById: session.user.id,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(report.id, reportId))
      .returning();
    const targetId = existing.ticketId ?? existing.commentId;
    if (targetId && shouldModerateTarget) {
      await tx.insert(moderationAudit).values({
        targetType: existing.ticketId ? "TICKET" : "COMMENT",
        targetId,
        action:
          parsed.data.decision === "APPROVED"
            ? "APPROVED"
            : existing.ticketId
              ? "SOFT_HIDDEN"
              : "SOFT_REMOVED",
        actorId: session.user.id,
        reason: parsed.data.reason ?? null,
      });
    }
    return updated ? { updated, targetId, shouldRevoke: parsed.data.decision === "REMOVED" } : null;
  });
  if (!result) {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }
  if (result.shouldRevoke && result.targetId) {
    await revokeAttachedImages(existing.ticketId ? "ticketId" : "commentId", result.targetId);
  }
  return c.json({ report: result.updated });
});
