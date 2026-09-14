import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { moderationDecisionSchema } from "../schemas";
import { isAdminRole } from "../session";
import { jsonError } from "../http";
import {
  decideModeration,
  getModerationAuditLog,
  getModerationQueue,
  type ModerationTargetType,
} from "../moderation-service";

export const moderationRouter = new OpenAPIHono<{ Variables: AppVariables }>();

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

moderationRouter.openapi(getModerationQueueRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Admin access required");
  }
  const items = await getModerationQueue();
  return c.json({ items });
});

moderationRouter.openapi(getModerationAuditRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Admin access required");
  }
  const audit = await getModerationAuditLog(200);
  return c.json({ audit });
});

moderationRouter.openapi(postModerationDecisionRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Admin access required");
  }
  const targetType = c.req.param("targetType").toUpperCase();
  const targetId = c.req.param("id");
  if (!["TICKET", "COMMENT"].includes(targetType) || !z.uuid().safeParse(targetId).success) {
    return jsonError(c, 400, "INVALID_MODERATION_TARGET", "Moderation target is invalid");
  }
  const parsed = moderationDecisionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_MODERATION_DECISION", "Moderation decision is invalid");
  }

  // SAFETY: targetType is validated above against ["TICKET", "COMMENT"].
  const result = await decideModeration({
    targetType: targetType as ModerationTargetType,
    targetId,
    decision: parsed.data.decision,
    actorId: session.user.id,
    reason: parsed.data.reason,
  });

  if (result.kind === "not-found") {
    return jsonError(c, 404, "MODERATION_TARGET_NOT_FOUND", "Moderation target was not found");
  }

  return c.json({ decision: result.decision, target: result.target });
});

export default moderationRouter;
