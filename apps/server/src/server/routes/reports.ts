import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { reportCreateSchema } from "../schemas";
import { serializeReport } from "../serializers";
import { createReport } from "../moderation-service";

export const reportsRouter = new OpenAPIHono<{ Variables: AppVariables }>();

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

reportsRouter.openapi(createReportRoute, async (c) => {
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

  const result = await createReport({
    reporterId: session.user.id,
    ticketId: parsed.data.ticketId,
    commentId: parsed.data.commentId,
    reason: parsed.data.reason,
    detail: parsed.data.detail,
  });

  if (result.kind === "duplicate") {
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
  if (result.kind === "target-not-found" || result.kind === "invalid-target") {
    return c.json(
      { error: { code: "REPORT_TARGET_NOT_FOUND", message: "Report target was not found" } },
      404,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "REPORT_CREATE_FAILED", message: "Report could not be created" } },
      500,
    );
  }

  return c.json(
    {
      report: serializeReport({
        report: result.report,
        reporter: { name: session.user.name, role: session.user.role },
      }),
    },
    201,
  );
});

export default reportsRouter;
