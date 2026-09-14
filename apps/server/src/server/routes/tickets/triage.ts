import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { findVisibleTicket, serializeTicket } from "../../serializers";
import { claimTicket } from "../../ticket-discussion-service";
import { invalidTicketIdError, isValidUuid } from "./helpers";
import { jsonError } from "../../http";

export const ticketTriageRouter = new OpenAPIHono<{ Variables: AppVariables }>();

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

ticketTriageRouter.openapi(claimTicketRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  const result = await claimTicket({
    ticketId,
    actorId: session.user.id,
    actorRole: session.user.role,
  });

  if (result.kind === "forbidden") {
    return jsonError(c, 403, "FORBIDDEN", "Staff access required");
  }
  if (result.kind === "not-found") {
    return jsonError(c, 404, "TICKET_NOT_FOUND", "Ticket was not found");
  }
  if (result.kind === "assigned") {
    return jsonError(c, 409, "TICKET_ASSIGNED", "Ticket is already assigned");
  }

  const detail = await findVisibleTicket(ticketId, session.user.id, session.user.role);
  if (!detail) {
    return jsonError(c, 404, "TICKET_NOT_FOUND", "Ticket was not found");
  }
  return c.json({
    ticket: serializeTicket({ ...detail, isAuthor: detail.ticket.authorId === session.user.id }),
  });
});

export default ticketTriageRouter;
