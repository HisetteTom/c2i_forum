import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { reportResolutionSchema } from "../schemas";
import { isAdminRole } from "../session";
import { decideModeration } from "../moderation-service";
import { jsonError } from "../http";

export const reportResolutionRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const resolveReportRoute = createRoute({
  method: "patch",
  path: "/api/admin/reports/{id}",
  tags: ["Reports"],
  summary: "Resolve a report (Admin only)",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Report resolved" },
    400: { description: "Invalid report ID or resolution payload" },
    403: { description: "Admin access required" },
    404: { description: "Report not found" },
  },
});

reportResolutionRouter.openapi(resolveReportRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Admin access required");
  }
  const reportId = c.req.param("id");
  if (!z.uuid().safeParse(reportId).success) {
    return jsonError(c, 400, "INVALID_REPORT_ID", "Report identifier is invalid");
  }
  const parsed = reportResolutionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_REPORT_RESOLUTION", "Report resolution is invalid");
  }

  const result = await decideModeration({
    reportId,
    decision: parsed.data.decision,
    actorId: session.user.id,
    reason: parsed.data.reason,
  });

  if (result.kind === "not-found") {
    return jsonError(c, 404, "REPORT_NOT_FOUND", "Report was not found");
  }

  return c.json({ report: result.report, decision: result.decision });
});

export default reportResolutionRouter;
