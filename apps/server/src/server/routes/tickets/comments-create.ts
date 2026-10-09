import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { createComment } from "../../ticket-discussion-service";
import { commentCreateSchema } from "../../schemas";
import { serializeComment } from "../../serializers";
import { jsonError } from "../../http";
import { sendDiscordWebhook } from "../../discord-service";
import {
  handleImageResultError,
  invalidTicketIdError,
  isImageResultError,
  isValidUuid,
} from "./helpers";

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
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }

  const parsed = commentCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_COMMENT", "Comment body is invalid");
  }

  const session = c.get("forumSession");
  const result = await createComment({
    ticketId,
    authorId: session.user.id,
    authorRole: session.user.role,
    body: parsed.data.body,
  });

  if (result.kind === "duplicate") {
    return jsonError(c, 409, "DUPLICATE_SUBMISSION", "Duplicate submission detected");
  }
  if (isImageResultError(result)) {
    const imageError = handleImageResultError(result);
    return c.json(imageError.body, imageError.status);
  }
  if (result.kind === "not-found") {
    return jsonError(c, 404, "TICKET_NOT_FOUND", "Ticket was not found");
  }
  if (result.kind === "closed") {
    return jsonError(c, 409, "TICKET_CLOSED", "Closed Tickets are read-only");
  }
  if (result.kind === "failed") {
    return jsonError(c, 500, "COMMENT_CREATE_FAILED", "Comment could not be created");
  }

  if (result.comment.moderationStatus === "APPROVED") {
    sendDiscordWebhook({
      type: "comment",
      ticketId,
      ticketTitle: result.ticketTitle,
      authorName: session.user.name,
      body: result.comment.body,
    }).catch(() => undefined);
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
