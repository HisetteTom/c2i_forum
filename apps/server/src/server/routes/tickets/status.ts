import app from "../../app";
import { z } from "zod";
import { changeTicketStatus, getTicketStatusHistory } from "../../ticket-discussion-service";
import { statusChangeSchema } from "../../schemas";

const invalidTicketIdError = {
  error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" },
};

import { createRoute } from "@hono/zod-openapi";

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

app.openapi(changeTicketStatusRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (session.user.role !== "ADMIN" && session.user.role !== "TECHNICIAN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = statusChangeSchema.safeParse(body);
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

app.openapi(getStatusHistoryRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  if (session.user.role !== "ADMIN" && session.user.role !== "TECHNICIAN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  const result = await getTicketStatusHistory(ticketId);
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  return c.json({ history: result.history });
});
