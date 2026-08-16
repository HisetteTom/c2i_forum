import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { report } from "@c2i_forum/db/schema/report";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, eq } from "drizzle-orm";
import { reportCreateSchema } from "../schemas";
import { serializeReport } from "../session";

import { createRoute } from "@hono/zod-openapi";

const createReportRoute = createRoute({
  method: "post",
  path: "/api/forum/reports",
  tags: ["Reports"],
  summary: "Create a report for ticket or comment",
  responses: {
    201: { description: "Report created" },
    400: { description: "Invalid report details" },
    404: { description: "Report target not found" },
    409: { description: "Duplicate open report exists" },
    500: { description: "Report creation failed" },
  },
});

app.openapi(createReportRoute, async (c) => {
  const session = c.get("forumSession");
  const parsed = reportCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      {
        error: { code: "INVALID_REPORT", message: "Report target, reason, and detail are invalid" },
      },
      400,
    );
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
  let created: typeof report.$inferSelect | undefined;
  try {
    [created] = await db
      .insert(report)
      .values({
        reporterId: session.user.id,
        ticketId: parsed.data.ticketId ?? null,
        commentId: parsed.data.commentId ?? null,
        reason: parsed.data.reason,
        detail: parsed.data.detail ?? null,
      })
      .returning();
  } catch (cause: unknown) {
    // SAFETY: Database unique violation errors are Error instances with a Postgres code property.
    if (
      cause instanceof Error &&
      "code" in cause &&
      (cause as { code: unknown }).code === "23505"
    ) {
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
    throw cause;
  }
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
