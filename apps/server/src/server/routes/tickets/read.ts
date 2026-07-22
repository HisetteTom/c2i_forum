import app from "../../app";
import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { category } from "@c2i_forum/db/schema/category";
import { user } from "@c2i_forum/db/schema/auth";
import { and, desc, eq, ilike, lt, ne, or } from "drizzle-orm";
import { ticketListQuerySchema } from "../../schemas";
import { z } from "zod";
import {
  decodeTicketCursor,
  encodeTicketCursor,
  findVisibleTicket,
  serializeTicket,
  ticketSelection,
} from "../../serializers";

app.get("/api/tickets", async (c) => {
  const parsed = ticketListQuerySchema.safeParse({
    status: c.req.query("status") || undefined,
    category: c.req.query("category") || undefined,
    search: c.req.query("search") || undefined,
    mine: c.req.query("mine") === "true",
    cursor: c.req.query("cursor") || undefined,
    limit: c.req.query("limit") || undefined,
  });
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET_QUERY",
          message: "Ticket filters are invalid",
        },
      },
      400,
    );
  }

  const cursor = parsed.data.cursor ? decodeTicketCursor(parsed.data.cursor) : null;
  if (parsed.data.cursor && !cursor) {
    return c.json(
      {
        error: {
          code: "INVALID_CURSOR",
          message: "Ticket cursor is invalid",
        },
      },
      400,
    );
  }

  const viewer = c.get("forumSession").user;
  const conditions = [
    viewer.role === "ADMIN"
      ? or(eq(ticket.isVisible, true), ne(ticket.moderationStatus, "APPROVED"))
      : or(
          and(eq(ticket.isVisible, true), eq(ticket.moderationStatus, "APPROVED")),
          eq(ticket.authorId, viewer.id),
        ),
    parsed.data.status ? eq(ticket.status, parsed.data.status) : ne(ticket.status, "CLOSED"),
  ];
  if (parsed.data.mine) {
    conditions.push(eq(ticket.authorId, c.get("forumSession").user.id));
  }
  if (parsed.data.category) {
    conditions.push(eq(category.slug, parsed.data.category));
  }
  if (parsed.data.search) {
    const search = `%${parsed.data.search}%`;
    conditions.push(or(ilike(ticket.title, search), ilike(ticket.body, search))!);
  }
  if (cursor) {
    conditions.push(
      or(
        lt(ticket.updatedAt, new Date(cursor.updatedAt)),
        and(eq(ticket.updatedAt, new Date(cursor.updatedAt)), lt(ticket.id, cursor.id)),
      )!,
    );
  }

  const rows = await db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(and(...conditions))
    .orderBy(desc(ticket.updatedAt), desc(ticket.id))
    .limit(parsed.data.limit + 1);

  const hasNextPage = rows.length > parsed.data.limit;
  if (hasNextPage) rows.pop();
  const last = rows.at(-1);

  return c.json({
    tickets: rows.map(serializeTicket),
    nextCursor: hasNextPage && last ? encodeTicketCursor(last.ticket) : null,
  });
});

app.get("/api/tickets/:id", async (c) => {
  const id = c.req.param("id");
  if (!z.string().uuid().safeParse(id).success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET_ID",
          message: "Ticket identifier is invalid",
        },
      },
      400,
    );
  }

  const viewer = c.get("forumSession").user;
  const row = await findVisibleTicket(id, viewer.id, viewer.role);

  if (!row) {
    return c.json(
      {
        error: {
          code: "TICKET_NOT_FOUND",
          message: "Ticket was not found",
        },
      },
      404,
    );
  }

  return c.json({
    ticket: serializeTicket({
      ...row,
      isAuthor: row.ticket.authorId === c.get("forumSession").user.id,
    }),
  });
});
