import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { revokeAttachedImages, setAttachedImagesVisibility } from "./image-service";
import { commentSelection, serializeReport, ticketSelection } from "./serializers";

export type ModerationDecision = "APPROVED" | "REDACTED" | "DELETED";
export type ModerationTargetType = "TICKET" | "COMMENT";

export async function getModerationQueue() {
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

  const ticketIds = openReports.flatMap((r) => (r.report.ticketId ? [r.report.ticketId] : []));
  const commentIds = openReports.flatMap((r) => (r.report.commentId ? [r.report.commentId] : []));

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
    reportTickets.map((t) => [t.id, { title: t.title, body: t.body }]),
  );
  const commentPreviewById = new Map(reportComments.map((c) => [c.id, { body: c.body }]));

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

  return [...held, ...reports].sort(
    (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
  );
}

export async function getModerationAuditLog(limit = 200) {
  const rows = await db
    .select({
      audit: moderationAudit,
      actor: { id: user.id, name: user.name, role: user.role },
    })
    .from(moderationAudit)
    .innerJoin(user, eq(moderationAudit.actorId, user.id))
    .orderBy(desc(moderationAudit.createdAt), desc(moderationAudit.id))
    .limit(limit);

  return rows.map(({ audit, actor }) => ({ ...audit, actor }));
}

export type CreateReportInput = {
  reporterId: string;
  ticketId?: string | null;
  commentId?: string | null;
  reason: typeof report.$inferInsert.reason;
  detail?: string | null;
};

export async function createReport(input: CreateReportInput) {
  const targetId = input.ticketId ?? input.commentId;
  if (!targetId) return { kind: "invalid-target" as const };

  const duplicate = await db.query.report.findFirst({
    where: and(
      eq(report.reporterId, input.reporterId),
      input.ticketId ? eq(report.ticketId, input.ticketId) : eq(report.commentId, input.commentId!),
      eq(report.status, "OPEN"),
    ),
  });
  if (duplicate) return { kind: "duplicate" as const };

  const targetExists = input.ticketId
    ? await db.query.ticket.findFirst({ where: eq(ticket.id, input.ticketId) })
    : await db.query.comment.findFirst({ where: eq(comment.id, input.commentId!) });
  if (!targetExists) return { kind: "target-not-found" as const };

  try {
    const [created] = await db
      .insert(report)
      .values({
        reporterId: input.reporterId,
        ticketId: input.ticketId ?? null,
        commentId: input.commentId ?? null,
        reason: input.reason,
        detail: input.detail ?? null,
      })
      .returning();
    return created ? { kind: "created" as const, report: created } : { kind: "failed" as const };
  } catch (cause: unknown) {
    // SAFETY: Database unique violation errors are Error instances with a Postgres code property.
    if (
      cause instanceof Error &&
      "code" in cause &&
      (cause as { code: unknown }).code === "23505"
    ) {
      return { kind: "duplicate" as const };
    }
    throw cause;
  }
}

type ModerationTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const TARGET_DESCRIPTORS = {
  TICKET: {
    table: ticket,
    imageField: "ticketId" as const,
    pendingWhere: (id: string) => and(eq(ticket.id, id), eq(ticket.moderationStatus, "PENDING")),
    redactValues: {
      title: "[REDACTED]",
      body: "[REDACTED]",
      moderationStatus: "APPROVED" as const,
      moderationMessage: null,
      isVisible: true,
    },
    approveValues: {
      moderationStatus: "APPROVED" as const,
      moderationMessage: null,
      isVisible: true,
    },
    afterRedactTx: undefined,
  },
  COMMENT: {
    table: comment,
    imageField: "commentId" as const,
    pendingWhere: (id: string) => and(eq(comment.id, id), eq(comment.moderationStatus, "PENDING")),
    redactValues: {
      body: "[REDACTED]",
      moderationStatus: "APPROVED" as const,
      moderationMessage: null,
      isRedacted: true,
    },
    approveValues: {
      moderationStatus: "APPROVED" as const,
      moderationMessage: null,
    },
    afterRedactTx: async (tx: ModerationTransaction, targetId: string) => {
      await tx
        .update(ticket)
        .set({ updatedAt: new Date() })
        .where(
          eq(
            ticket.id,
            sql`(SELECT ${comment.ticketId} FROM ${comment} WHERE ${comment.id} = ${targetId})`,
          ),
        );
    },
  },
};

export type DecideModerationInput = {
  targetType?: ModerationTargetType;
  targetId?: string;
  decision: ModerationDecision;
  actorId: string;
  reason?: string | null;
  reportId?: string;
};

export async function decideModeration(input: DecideModerationInput) {
  let targetType = input.targetType;
  let targetId = input.targetId;

  if (input.reportId) {
    const existingReport = await db.query.report.findFirst({
      where: eq(report.id, input.reportId),
    });
    if (!existingReport) return { kind: "not-found" as const };
    targetType = existingReport.ticketId ? "TICKET" : "COMMENT";
    targetId = (existingReport.ticketId ?? existingReport.commentId)!;
  }

  if (!targetType || !targetId) return { kind: "not-found" as const };

  const descriptor = TARGET_DESCRIPTORS[targetType];
  const isApproved = input.decision === "APPROVED";
  const isRedacted = input.decision === "REDACTED";
  const isDeleted = input.decision === "DELETED";

  const result = await db.transaction(async (tx) => {
    if (isDeleted) {
      const query = input.reportId
        ? tx.delete(descriptor.table).where(eq(descriptor.table.id, targetId))
        : tx.delete(descriptor.table).where(descriptor.pendingWhere(targetId));
      const [deleted] = await query.returning({ id: descriptor.table.id });
      if (!deleted) return null;
    } else if (isRedacted) {
      const [updated] = await tx
        .update(descriptor.table)
        .set(descriptor.redactValues)
        .where(
          input.reportId ? eq(descriptor.table.id, targetId) : descriptor.pendingWhere(targetId),
        )
        .returning();
      if (!updated) return null;
      await setAttachedImagesVisibility(tx, descriptor.imageField, targetId, false);
      if (descriptor.afterRedactTx) {
        await descriptor.afterRedactTx(tx, targetId);
      }
    } else if (isApproved && !input.reportId) {
      const [updated] = await tx
        .update(descriptor.table)
        .set(descriptor.approveValues)
        .where(descriptor.pendingWhere(targetId))
        .returning();
      if (!updated) return null;
      await setAttachedImagesVisibility(tx, descriptor.imageField, targetId, true);
    }

    const [updatedReport] =
      input.reportId && !isDeleted
        ? await tx
            .update(report)
            .set({
              status: "RESOLVED",
              resolution: input.reason ?? input.decision,
              resolvedById: input.actorId,
              resolvedAt: new Date(),
            })
            .where(eq(report.id, input.reportId))
            .returning()
        : [];

    await tx.insert(moderationAudit).values({
      targetType,
      targetId,
      action: input.decision,
      source: input.reportId ? "REPORT" : "HELD",
      actorId: input.actorId,
      reason: input.reason ?? null,
    });

    return { targetType, targetId, report: updatedReport ?? null };
  });

  if (!result) return { kind: "not-found" as const };

  if (isDeleted || isRedacted) {
    await revokeAttachedImages(descriptor.imageField, targetId);
  }

  return {
    kind: "success" as const,
    target: { type: result.targetType, id: result.targetId },
    report: result.report,
    decision: input.decision,
  };
}
