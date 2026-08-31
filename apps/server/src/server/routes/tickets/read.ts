import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { category } from "@c2i_forum/db/schema/category";
import { user } from "@c2i_forum/db/schema/auth";
import { and, count, desc, eq, lt, ne, or, sql } from "drizzle-orm";
import { ticketListQuerySchema } from "../../schemas";
import {
  decodeTicketCursor,
  decodeCommentCursor,
  encodeTicketCursor,
  findVisibleTicket,
  serializeTicket,
  ticketSelection,
} from "../../serializers";

export const ticketReadRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const getTicketsRoute = createRoute({
  method: "get",
  path: "/api/tickets",
  tags: ["Tickets"],
  summary: "List tickets with search and pagination",
  request: {
    query: z.object({
      status: z.string().optional(),
      category: z.string().optional(),
      search: z.string().optional(),
      mine: z.string().optional(),
      cursor: z.string().optional(),
      limit: z.string().optional(),
      page: z.string().optional(),
    }),
  },
  responses: {
    200: { description: "Paginated tickets list" },
    400: { description: "Invalid ticket query or cursor" },
  },
});

const getTicketByIdRoute = createRoute({
  method: "get",
  path: "/api/tickets/{id}",
  tags: ["Tickets"],
  summary: "Get ticket details by ID",
  request: {
    params: z.object({ id: z.string() }),
    query: z.object({ commentsCursor: z.string().optional() }),
  },
  responses: {
    200: { description: "Ticket detail" },
    400: { description: "Invalid ticket ID" },
    404: { description: "Ticket not found" },
  },
});

ticketReadRouter.openapi(getTicketsRoute, async (c) => {
  const parsed = ticketListQuerySchema.safeParse({
    status: c.req.query("status") || undefined,
    category: c.req.query("category") || undefined,
    search: c.req.query("search") || undefined,
    mine: c.req.query("mine") === "true",
    cursor: c.req.query("cursor") || undefined,
    limit: c.req.query("limit") || undefined,
    page: c.req.query("page") || undefined,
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
    conditions.push(
      sql`to_tsvector('simple', coalesce(${ticket.title}, '') || ' ' || coalesce(${ticket.body}, ''))
          @@ websearch_to_tsquery('simple', ${parsed.data.search})`,
    );
  }

  const limit = parsed.data.limit;
  const requestedPage = parsed.data.page;
  const initialOffset = (requestedPage - 1) * limit;

  const countConditions = [...conditions];

  const countQuery = parsed.data.category
    ? db
        .select({ total: count() })
        .from(ticket)
        .innerJoin(category, eq(ticket.categoryId, category.id))
        .where(and(...countConditions))
    : db
        .select({ total: count() })
        .from(ticket)
        .where(and(...countConditions));

  const rowsQueryConditions = [...conditions];
  if (cursor) {
    const cursorUpdatedAt = cursor.updatedAt.replace("T", " ").replace("Z", "");
    const cursorTimestamp = sql`${sql.param(cursorUpdatedAt)}::timestamp`;
    rowsQueryConditions.push(
      or(
        sql`${ticket.updatedAt} < ${cursorTimestamp}`,
        and(sql`${ticket.updatedAt} = ${cursorTimestamp}`, lt(ticket.id, cursor.id)),
      )!,
    );
  }

  const rowsQuery = db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(and(...rowsQueryConditions))
    .orderBy(desc(ticket.updatedAt), desc(ticket.id))
    .limit(limit + 1)
    .offset(cursor ? 0 : initialOffset);

  const [[countRow], rows] = await Promise.all([countQuery, rowsQuery]);

  const totalCount = Number(countRow?.total ?? 0);
  const totalPages = Math.ceil(totalCount / limit) || 1;
  const page = Math.min(Math.max(requestedPage, 1), totalPages);

  const hasNextPage = rows.length > limit;
  if (hasNextPage) rows.pop();
  const last = rows.at(-1);

  return c.json({
    tickets: rows.map((r) => serializeTicket(r, { isList: true })),
    totalCount,
    totalPages,
    page,
    nextCursor: hasNextPage && last ? encodeTicketCursor(last.ticket) : null,
  });
});

ticketReadRouter.openapi(getTicketByIdRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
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
  const commentsCursorValue = c.req.query("commentsCursor");
  const commentsCursor = commentsCursorValue ? decodeCommentCursor(commentsCursorValue) : null;
  if (commentsCursorValue && !commentsCursor) {
    return c.json(
      { error: { code: "INVALID_COMMENTS_CURSOR", message: "Comments cursor is invalid" } },
      400,
    );
  }
  const row = await findVisibleTicket(id, viewer.id, viewer.role, commentsCursor);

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

export default ticketReadRouter;
