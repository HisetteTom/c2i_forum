import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { createComment } from "../../ticket-discussion-service";
import { commentCreateSchema } from "../../schemas";
import { serializeComment } from "../../serializers";

export const commentsCreateRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const createCommentRoute = createRoute({
  method: "post",
  path: "/api/tickets/{id}/comments",
  tags: ["Comments"],
  summary: "Add comment to a ticket",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    201: { description: "Comment created" },
    400: { description: "Invalid ticket ID, comment body, or image references" },
    404: { description: "Ticket not found" },
    409: { description: "Ticket closed or duplicate submission" },
    500: { description: "Comment creation failed" },
  },
});

commentsCreateRouter.openapi(createCommentRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!z.uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }

  const parsed = commentCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const result = await createComment({
    ticketId,
    authorId: session.user.id,
    authorRole: session.user.role,
    body: parsed.data.body,
  });

  if (result.kind === "duplicate") {
    return c.json(
      { error: { code: "DUPLICATE_SUBMISSION", message: "Duplicate submission detected" } },
      409,
    );
  }
  if (result.kind === "invalid-image-reference") {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: result.message } }, 400);
  }
  if (result.kind === "image-limit-exceeded") {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: result.message,
        },
      },
      400,
    );
  }
  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_CREATE_FAILED", message: "Comment could not be created" } },
      500,
    );
  }

  return c.json(
    {
      comment: serializeComment({
        comment: result.comment,
        author: { name: session.user.name, role: session.user.role },
        isAuthor: true,
      }),
      ticket: { id: ticketId, status: result.status },
    },
    201,
  );
});

export default commentsCreateRouter;
