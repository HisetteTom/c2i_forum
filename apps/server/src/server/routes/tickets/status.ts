import app from "../../app";
import { db } from "@c2i_forum/db";
import { user } from "@c2i_forum/db/schema/auth";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { allowedStatusTransitions, statusChangeSchema } from "../../schemas";
app.post("/api/tickets/:id/status", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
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

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({ id: ticket.id, status: ticket.status, isVisible: ticket.isVisible })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.status === parsed.data.status) return { kind: "unchanged" as const };
    if (!allowedStatusTransitions[current.status].includes(parsed.data.status)) {
      return { kind: "invalid-transition" as const };
    }

    const now = new Date();
    const [updated] = await tx
      .update(ticket)
      .set({ status: parsed.data.status, updatedAt: now })
      .where(and(eq(ticket.id, ticketId), eq(ticket.status, current.status)))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    if (!updated) return { kind: "failed" as const };
    await tx.insert(ticketStatusHistory).values({
      ticketId,
      fromStatus: current.status,
      toStatus: parsed.data.status,
      changedById: session.user.id,
    });
    return { kind: "updated" as const, ticket: updated };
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

app.get("/api/tickets/:id/status-history", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  if (session.user.role !== "ADMIN" && session.user.role !== "TECHNICIAN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  const [currentTicket] = await db
    .select({ id: ticket.id })
    .from(ticket)
    .where(eq(ticket.id, ticketId))
    .limit(1);
  if (!currentTicket) {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }

  const rows = await db
    .select({
      id: ticketStatusHistory.id,
      fromStatus: ticketStatusHistory.fromStatus,
      toStatus: ticketStatusHistory.toStatus,
      createdAt: ticketStatusHistory.createdAt,
      changedBy: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    })
    .from(ticketStatusHistory)
    .innerJoin(user, eq(ticketStatusHistory.changedById, user.id))
    .where(eq(ticketStatusHistory.ticketId, ticketId))
    .orderBy(asc(ticketStatusHistory.createdAt), asc(ticketStatusHistory.id));

  return c.json({ history: rows });
});
