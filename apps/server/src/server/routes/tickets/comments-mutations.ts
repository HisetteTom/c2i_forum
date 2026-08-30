import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { deleteComment, updateComment } from "../../ticket-discussion-service";
import { commentUpdateSchema } from "../../schemas";
import { serializeComment } from "../../serializers";

export const commentsMutationsRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const invalidCommentIdError = {
  error: { code: "INVALID_COMMENT_ID", message: "Comment identifier is invalid" },
};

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
  if (!z.uuid().safeParse(ticketId).success || !z.uuid().safeParse(commentId).success) {
    return c.json(invalidCommentIdError, 400);
  }

  const parsed = commentUpdateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const result = await updateComment({
    ticketId,
    commentId,
    authorId: session.user.id,
    body: parsed.data.body,
  });

  if (result.kind === "invalid-image-reference") {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: result.message } }, 400);
  }
  if (result.kind === "image-limit-exceeded") {
    return c.json({ error: { code: "IMAGE_LIMIT_EXCEEDED", message: result.message } }, 400);
  }
  if (result.kind === "not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Comment ownership required" } }, 403);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "redacted") {
    return c.json(
      { error: { code: "COMMENT_REDACTED", message: "Redacted Comments cannot be edited" } },
      409,
    );
  }
  if (result.kind === "solution-protected") {
    return c.json(
      { error: { code: "SOLUTION_PROTECTED", message: "Clear the solution before editing it" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_UPDATE_FAILED", message: "Comment could not be updated" } },
      500,
    );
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
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Comment ownership required" } }, 403);
  }
  if (result.kind === "closed") {
    return c.json(
      { error: { code: "TICKET_CLOSED", message: "Closed Tickets are read-only" } },
      409,
    );
  }
  if (result.kind === "redacted") {
    return c.json(
      { error: { code: "COMMENT_REDACTED", message: "Redacted Comments cannot be deleted" } },
      409,
    );
  }
  if (result.kind === "solution-protected") {
    return c.json(
      { error: { code: "SOLUTION_PROTECTED", message: "Clear the solution before deleting it" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "COMMENT_DELETE_FAILED", message: "Comment could not be deleted" } },
      500,
    );
  }

  return c.json(serializeOwnComment(result.comment, session.user));
});

export default commentsMutationsRouter;
