import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { deleteComment, updateComment } from "../../ticket-discussion-service";
import { commentUpdateSchema } from "../../schemas";
import { serializeComment } from "../../serializers";
import { jsonError } from "../../http";
import {
  handleImageResultError,
  invalidCommentIdError,
  isImageResultError,
  isValidUuid,
} from "./helpers";

export const commentsMutationsRouter = new OpenAPIHono<{ Variables: AppVariables }>();

function serializeOwnComment(
  comment: Parameters<typeof serializeComment>[0]["comment"],
  author: { name: string; role: string },
) {
  return { comment: serializeComment({ comment, author, isAuthor: true }) };
}

const updateCommentRoute = createRoute({
  method: "patch",
  path: "/api/tickets/{id}/comments/{commentId}",
  tags: ["Comments"],
  summary: "Update a comment",
  request: {
    params: z.object({ id: z.string(), commentId: z.string() }),
  },
  responses: {
    200: { description: "Comment updated" },
    400: { description: "Invalid comment ID or body" },
    403: { description: "Comment ownership required" },
    404: { description: "Comment not found" },
    409: { description: "Ticket closed, comment redacted, or solution protected" },
    500: { description: "Update failed" },
  },
});

const deleteCommentRoute = createRoute({
  method: "delete",
  path: "/api/tickets/{id}/comments/{commentId}",
  tags: ["Comments"],
  summary: "Delete a comment",
  request: {
    params: z.object({ id: z.string(), commentId: z.string() }),
  },
  responses: {
    200: { description: "Comment deleted" },
    400: { description: "Invalid comment ID" },
    403: { description: "Comment ownership required" },
    404: { description: "Comment not found" },
    409: { description: "Ticket closed, comment redacted, or solution protected" },
    500: { description: "Delete failed" },
  },
});

commentsMutationsRouter.openapi(updateCommentRoute, async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (!isValidUuid(ticketId) || !isValidUuid(commentId)) {
    return c.json(invalidCommentIdError, 400);
  }

  const parsed = commentUpdateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_COMMENT", "Comment body is invalid");
  }

  const session = c.get("forumSession");
  const result = await updateComment({
    ticketId,
    commentId,
    authorId: session.user.id,
    body: parsed.data.body,
  });

  if (isImageResultError(result)) {
    const imageError = handleImageResultError(result);
    return c.json(imageError.body, imageError.status);
  }
  if (result.kind === "not-found") {
    return jsonError(c, 404, "COMMENT_NOT_FOUND", "Comment was not found");
  }
  if (result.kind === "forbidden") {
    return jsonError(c, 403, "FORBIDDEN", "Comment ownership required");
  }
  if (result.kind === "closed") {
    return jsonError(c, 409, "TICKET_CLOSED", "Closed Tickets are read-only");
  }
  if (result.kind === "redacted") {
    return jsonError(c, 409, "COMMENT_REDACTED", "Redacted Comments cannot be edited");
  }
  if (result.kind === "solution-protected") {
    return jsonError(c, 409, "SOLUTION_PROTECTED", "Clear the solution before editing it");
  }
  if (result.kind === "failed") {
    return jsonError(c, 500, "COMMENT_UPDATE_FAILED", "Comment could not be updated");
  }

  return c.json(serializeOwnComment(result.comment, session.user));
});

commentsMutationsRouter.openapi(deleteCommentRoute, async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (!z.uuid().safeParse(ticketId).success || !z.uuid().safeParse(commentId).success) {
    return c.json(invalidCommentIdError, 400);
  }

  const session = c.get("forumSession");
  const result = await deleteComment({
    ticketId,
    commentId,
    authorId: session.user.id,
  });

  if (result.kind === "not-found") {
    return jsonError(c, 404, "COMMENT_NOT_FOUND", "Comment was not found");
  }
  if (result.kind === "forbidden") {
    return jsonError(c, 403, "FORBIDDEN", "Comment ownership required");
  }
  if (result.kind === "closed") {
    return jsonError(c, 409, "TICKET_CLOSED", "Closed Tickets are read-only");
  }
  if (result.kind === "redacted") {
    return jsonError(c, 409, "COMMENT_REDACTED", "Redacted Comments cannot be deleted");
  }
  if (result.kind === "solution-protected") {
    return jsonError(c, 409, "SOLUTION_PROTECTED", "Clear the solution before deleting it");
  }
  if (result.kind === "failed") {
    return jsonError(c, 500, "COMMENT_DELETE_FAILED", "Comment could not be deleted");
  }

  return c.json(serializeOwnComment(result.comment, session.user));
});

export default commentsMutationsRouter;
