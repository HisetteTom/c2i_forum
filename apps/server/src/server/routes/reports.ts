import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { reportCreateSchema } from "../schemas";
import { serializeReport } from "../serializers";
import { createReport } from "../moderation-service";
import { jsonError } from "../http";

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
    return jsonError(c, 400, "INVALID_REPORT", "Report target, reason, and detail are invalid");
  }

  const result = await createReport({
    reporterId: session.user.id,
    ticketId: parsed.data.ticketId,
    commentId: parsed.data.commentId,
    reason: parsed.data.reason,
    detail: parsed.data.detail,
  });

  if (result.kind === "duplicate") {
    return jsonError(c, 409, "DUPLICATE_REPORT", "An open report already exists for this target");
  }
  if (result.kind === "target-not-found" || result.kind === "invalid-target") {
    return jsonError(c, 404, "REPORT_TARGET_NOT_FOUND", "Report target was not found");
  }
  if (result.kind === "failed") {
    return jsonError(c, 500, "REPORT_CREATE_FAILED", "Report could not be created");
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
