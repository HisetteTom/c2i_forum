import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq } from "drizzle-orm";
import {
  reportCreateSchema,
  reportRateLimit,
  reportRateLedger,
  reportRateWindowMs,
} from "../schemas";
import { isStaffRole, serializeReport } from "../session";

app.post("/api/forum/reports", async (c) => {
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = reportCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: { code: "INVALID_REPORT", message: "Report target, reason, and detail are invalid" },
      },
      400,
    );
  }
  const targetKey = `${parsed.data.ticketId ? "TICKET" : "COMMENT"}:${parsed.data.ticketId ?? parsed.data.commentId}`;
  const rateKey = `${session.user.id}:${targetKey}`;
  const now = Date.now();
  const rate = reportRateLedger.get(rateKey);
  if (!rate || now - rate.startedAt >= reportRateWindowMs) {
    reportRateLedger.set(rateKey, { startedAt: now, count: 1 });
  } else if (rate.count >= reportRateLimit) {
    return c.json(
      { error: { code: "RATE_LIMITED", message: "Report submission rate limit reached" } },
      429,
    );
  } else {
    rate.count += 1;
  }
  const duplicate = await db.query.report.findFirst({
    where: and(
      eq(report.reporterId, session.user.id),
      parsed.data.ticketId
        ? eq(report.ticketId, parsed.data.ticketId)
        : eq(report.commentId, parsed.data.commentId!),
      eq(report.status, "OPEN"),
    ),
  });
  if (duplicate) {
    return c.json(
      {
        error: {
          code: "DUPLICATE_REPORT",
          message: "An open report already exists for this target",
        },
      },
      409,
    );
  }
  const targetExists = parsed.data.ticketId
    ? await db.query.ticket.findFirst({ where: eq(ticket.id, parsed.data.ticketId) })
    : await db.query.comment.findFirst({ where: eq(comment.id, parsed.data.commentId!) });
  if (!targetExists) {
    return c.json(
      { error: { code: "REPORT_TARGET_NOT_FOUND", message: "Report target was not found" } },
      404,
    );
  }
  if (parsed.data.commentId) {
    const targetComment = await db.query.comment.findFirst({
      where: eq(comment.id, parsed.data.commentId),
    });
    if (!targetComment) {
      return c.json(
        { error: { code: "REPORT_TARGET_NOT_FOUND", message: "Report target was not found" } },
        404,
      );
    }
  }
  const [created] = await db
    .insert(report)
    .values({
      reporterId: session.user.id,
      ticketId: parsed.data.ticketId ?? null,
      commentId: parsed.data.commentId ?? null,
      reason: parsed.data.reason,
      detail: parsed.data.detail ?? null,
    })
    .returning();
  if (!created) {
    return c.json(
      { error: { code: "REPORT_CREATE_FAILED", message: "Report could not be created" } },
      500,
    );
  }
  return c.json(
    {
      report: serializeReport({
        report: created,
        reporter: { name: session.user.name, role: session.user.role },
      }),
    },
    201,
  );
});
