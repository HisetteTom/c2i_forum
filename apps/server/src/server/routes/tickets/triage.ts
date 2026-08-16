import app from "../../app";
import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { notification } from "@c2i_forum/db/schema/notification";
import { and, eq } from "drizzle-orm";
import { createRoute, z } from "@hono/zod-openapi";
import { findVisibleTicket, serializeTicket } from "../../serializers";
import { isStaffRole } from "../../session";

import { notificationBus } from "../../notification-bus";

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
  if (!isStaffRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }
  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ assigneeId: ticket.assigneeId, authorId: ticket.authorId })
      .from(ticket)
      .where(and(eq(ticket.id, ticketId), eq(ticket.isVisible, true)))
      .limit(1);
    if (!current) return "not-found" as const;
    if (current.assigneeId && current.assigneeId !== session.user.id) return "assigned" as const;
    await tx
      .update(ticket)
      .set({ assigneeId: current.assigneeId ? null : session.user.id })
      .where(eq(ticket.id, ticketId));
    if (!current.assigneeId && current.authorId !== session.user.id) {
      const [inserted] = await tx
        .insert(notification)
        .values({
          recipientId: current.authorId,
          ticketId,
          type: "TICKET_ASSIGNED",
          message: "A technician claimed your ticket.",
        })
        .returning();
      if (inserted) {
        notificationBus.emitNotification(inserted);
      }
    }
    return "updated" as const;
  });
  if (result === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result === "assigned") {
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
