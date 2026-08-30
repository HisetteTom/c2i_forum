import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { isStaffRole } from "../../session";
import { changeTicketStatus, getTicketStatusHistory } from "../../ticket-discussion-service";
import { statusChangeSchema } from "../../schemas";

export const ticketStatusRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const invalidTicketIdError = {
  error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" },
};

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
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  const parsed = statusChangeSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_STATUS", message: "Ticket status is invalid" } }, 400);
  }

  const result = await changeTicketStatus({
    ticketId,
    status: parsed.data.status,
    actorId: session.user.id,
    actorRole: session.user.role,
  });
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "unchanged") {
    return c.json(
      { error: { code: "STATUS_UNCHANGED", message: "Ticket already has that status" } },
      409,
    );
  }
  if (result.kind === "invalid-transition") {
    return c.json(
      { error: { code: "INVALID_STATUS_TRANSITION", message: "Status transition is not allowed" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "STATUS_UPDATE_FAILED", message: "Ticket status could not be updated" } },
      500,
    );
  }

  return c.json({ ticket: result.ticket });
});

ticketStatusRouter.openapi(getStatusHistoryRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  const result = await getTicketStatusHistory(ticketId);
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  return c.json({ history: result.history });
});

export default ticketStatusRouter;
