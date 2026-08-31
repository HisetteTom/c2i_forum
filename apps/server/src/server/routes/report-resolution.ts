import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { reportResolutionSchema } from "../schemas";
import { isAdminRole } from "../session";
import { decideModeration } from "../moderation-service";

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
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const reportId = c.req.param("id");
  if (!z.uuid().safeParse(reportId).success) {
    return c.json(
      { error: { code: "INVALID_REPORT_ID", message: "Report identifier is invalid" } },
      400,
    );
  }
  const parsed = reportResolutionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_REPORT_RESOLUTION", message: "Report resolution is invalid" } },
      400,
    );
  }

  const result = await decideModeration({
    reportId,
    decision: parsed.data.decision,
    actorId: session.user.id,
    reason: parsed.data.reason,
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }

  return c.json({ report: result.report, decision: result.decision });
});

export default reportResolutionRouter;
