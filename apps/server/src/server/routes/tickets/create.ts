import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { categorySlugPattern, ticketCreateSchema } from "../../schemas";
import { serializeTicket } from "../../serializers";
import { createTicket } from "../../ticket-discussion-service";
import { jsonError } from "../../http";
import { sendDiscordWebhook } from "../../discord-service";

export const createTicketRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const createTicketRoute = createRoute({
  method: "post",
  path: "/api/tickets",
  tags: ["Tickets"],
  summary: "Create a new ticket",
  responses: {
    201: { description: "Ticket created" },
    400: { description: "Invalid ticket parameters or image references" },
    404: { description: "Category not found" },
    409: { description: "Category inactive or duplicate submission" },
    500: { description: "Ticket creation failed" },
  },
});

const errorMap = {
  "category-not-found": [404, "CATEGORY_NOT_FOUND", "Category was not found"],
  "category-inactive": [409, "CATEGORY_INACTIVE", "Category is archived"],
  duplicate: [409, "DUPLICATE_SUBMISSION", "Duplicate submission detected"],
  failed: [500, "TICKET_CREATE_FAILED", "Ticket could not be created"],
} as const;

createTicketRouter.openapi(createTicketRoute, async (c) => {
  const parsed = ticketCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_TICKET", "Ticket title, body, and Category are invalid");
  }
  if (!categorySlugPattern.test(parsed.data.categorySlug)) {
    return jsonError(
      c,
      400,
      "INVALID_CATEGORY",
      "Category slug must use lowercase letters, numbers, and hyphens",
    );
  }

  const session = c.get("forumSession");
  const result = await createTicket({
    authorId: session.user.id,
    categorySlug: parsed.data.categorySlug,
    title: parsed.data.title,
    body: parsed.data.body,
  });

  if (result.kind === "invalid-image-reference" || result.kind === "image-limit-exceeded") {
    const code =
      result.kind === "invalid-image-reference"
        ? "INVALID_IMAGE_REFERENCE"
        : "IMAGE_LIMIT_EXCEEDED";
    return c.json({ error: { code, message: result.message } }, 400);
  }
  if (result.kind !== "created") {
    const [status, code, message] = errorMap[result.kind];
    return c.json({ error: { code, message } }, status);
  }

  if (result.ticket.moderationStatus === "APPROVED") {
    sendDiscordWebhook({
      type: "ticket",
      ticketId: result.ticket.id,
      title: result.ticket.title,
      authorName: session.user.name,
      categoryName: result.category.name,
      body: result.ticket.body,
    }).catch(() => undefined);
  }

  return c.json(
    {
      ticket: serializeTicket({
        ticket: result.ticket,
        author: { name: session.user.name, role: session.user.role },
        category: result.category,
      }),
    },
    201,
  );
});

export default createTicketRouter;
