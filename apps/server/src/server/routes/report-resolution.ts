import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { reportResolutionSchema } from "../schemas";
import { isAdminRole } from "../session";
import { revokeAttachedImages, setAttachedImagesVisibility } from "../image-service";

app.patch("/api/admin/reports/:id", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const reportId = c.req.param("id");
  if (!z.uuid().safeParse(reportId).success) {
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
  const isAllowed = parsed.data.decision === "APPROVED";
  const isRedacted = parsed.data.decision === "REDACTED";
  const action = isAllowed ? "APPROVED" : isRedacted ? "REDACTED" : "DELETED";
  if (parsed.data.decision === "DELETED") {
    await revokeAttachedImages(
      existing.ticketId ? "ticketId" : "commentId",
      existing.ticketId ?? existing.commentId!,
    );
  }
  const result = await db.transaction(async (tx) => {
    if (parsed.data.decision === "DELETED" && existing.ticketId) {
      await tx.delete(ticket).where(eq(ticket.id, existing.ticketId));
    } else if (parsed.data.decision === "DELETED" && existing.commentId) {
      await tx.delete(comment).where(eq(comment.id, existing.commentId));
    } else if (isRedacted && existing.ticketId) {
      await tx
        .update(ticket)
        .set({
          title: "[REDACTED]",
          body: "[REDACTED]",
          moderationStatus: "APPROVED",
          moderationMessage: null,
          isVisible: true,
          updatedAt: new Date(),
        })
        .where(eq(ticket.id, existing.ticketId));
      await setAttachedImagesVisibility(tx, "ticketId", existing.ticketId, false);
    } else if (isRedacted && existing.commentId) {
      await tx
        .update(comment)
        .set({
          body: "[REDACTED]",
          moderationStatus: "APPROVED",
          moderationMessage: null,
          isRedacted: true,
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
      await setAttachedImagesVisibility(tx, "commentId", existing.commentId, false);
    }
    const [updated] =
      parsed.data.decision === "DELETED"
        ? []
        : await tx
            .update(report)
            .set({
              status: "RESOLVED",
              resolution: parsed.data.reason ?? parsed.data.decision,
              resolvedById: session.user.id,
              resolvedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(report.id, reportId))
            .returning();
    const targetId = existing.ticketId ?? existing.commentId;
    if (targetId) {
      await tx.insert(moderationAudit).values({
        targetType: existing.ticketId ? "TICKET" : "COMMENT",
        targetId,
        action,
        source: "REPORT",
        actorId: session.user.id,
        reason: parsed.data.reason ?? null,
      });
    }
    return {
      updated: updated ?? null,
      targetId,
      shouldRevoke: !isAllowed && parsed.data.decision !== "DELETED",
    };
  });
  if (!result) {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }
  if (result.shouldRevoke && result.targetId) {
    await revokeAttachedImages(existing.ticketId ? "ticketId" : "commentId", result.targetId);
  }
  return c.json({ report: result.updated, decision: parsed.data.decision });
});
