import app from "../../app";
import { createRoute, z } from "@hono/zod-openapi";
import { findVisibleTicket, serializeTicket } from "../../serializers";
import { claimTicket } from "../../ticket-discussion-service";

const ticketParams = z.object({ id: z.string() });

const claimTicketRoute = createRoute({
  method: "post",
  path: "/api/tickets/{id}/claim",
  tags: ["Tickets"],
  summary: "Claim or release a ticket (Staff only)",
  request: { params: ticketParams },
  responses: {
    200: { description: "Ticket assignment updated" },
    400: { description: "Invalid ticket ID" },
    403: { description: "Staff access required" },
    404: { description: "Ticket not found" },
    409: { description: "Ticket is assigned to another staff member" },
  },
});

app.openapi(claimTicketRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  const result = await claimTicket({
    ticketId,
    actorId: session.user.id,
    actorRole: session.user.role,
  });

  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "assigned") {
    return c.json(
      { error: { code: "TICKET_ASSIGNED", message: "Ticket is already assigned" } },
      409,
    );
  }

  const detail = await findVisibleTicket(ticketId, session.user.id, session.user.role);
  if (!detail) {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  return c.json({
    ticket: serializeTicket({ ...detail, isAuthor: detail.ticket.authorId === session.user.id }),
  });
});
