import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { isStaffRole } from "../../session";
import { changeTicketStatus, getTicketStatusHistory } from "../../ticket-discussion-service";
import { statusChangeSchema } from "../../schemas";
import { invalidTicketIdError, isValidUuid } from "./helpers";
import { jsonError } from "../../http";

export const ticketStatusRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const changeTicketStatusRoute = createRoute({
  method: "post",
  path: "/api/tickets/{id}/status",
  tags: ["Status"],
  summary: "Change ticket status (Staff only)",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Status changed" },
    400: { description: "Invalid ticket ID or status" },
    403: { description: "Staff access required" },
    404: { description: "Ticket not found" },
    409: { description: "Status unchanged or transition invalid" },
    500: { description: "Status update failed" },
  },
});

const getStatusHistoryRoute = createRoute({
  method: "get",
  path: "/api/tickets/{id}/status-history",
  tags: ["Status"],
  summary: "Get status history for a ticket (Staff only)",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Status history" },
    400: { description: "Invalid ticket ID" },
    403: { description: "Staff access required" },
    404: { description: "Ticket not found" },
  },
});

ticketStatusRouter.openapi(changeTicketStatusRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Staff access required");
  }

  const parsed = statusChangeSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_STATUS", "Ticket status is invalid");
  }

  const result = await changeTicketStatus({
    ticketId,
    status: parsed.data.status,
    actorId: session.user.id,
    actorRole: session.user.role,
  });
  if (result.kind === "not-found") {
    return jsonError(c, 404, "TICKET_NOT_FOUND", "Ticket was not found");
  }
  if (result.kind === "unchanged") {
    return jsonError(c, 409, "STATUS_UNCHANGED", "Ticket already has that status");
  }
  if (result.kind === "invalid-transition") {
    return jsonError(c, 409, "INVALID_STATUS_TRANSITION", "Status transition is not allowed");
  }
  if (result.kind === "failed") {
    return jsonError(c, 500, "STATUS_UPDATE_FAILED", "Ticket status could not be updated");
  }

  return c.json({ ticket: result.ticket });
});

ticketStatusRouter.openapi(getStatusHistoryRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return jsonError(c, 403, "FORBIDDEN", "Staff access required");
  }

  const result = await getTicketStatusHistory(ticketId);
  if (result.kind === "not-found") {
    return jsonError(c, 404, "TICKET_NOT_FOUND", "Ticket was not found");
  }
  return c.json({ history: result.history });
});

export default ticketStatusRouter;
