import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import { clearSolution, setSolution } from "../../ticket-discussion-service";
import { solutionSchema } from "../../schemas";
import { invalidTicketIdError, isValidUuid } from "./helpers";

export const ticketSolutionRouter = new OpenAPIHono<{ Variables: AppVariables }>();

function handleSolutionCommonError(result: { kind: string }) {
  if (result.kind === "not-found") {
    return {
      status: 404 as const,
      body: { error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } },
    };
  }
  if (result.kind === "forbidden") {
    return {
      status: 403 as const,
      body: { error: { code: "FORBIDDEN", message: "Ticket ownership required" } },
    };
  }
  if (result.kind === "inactive") {
    return {
      status: 409 as const,
      body: { error: { code: "SOLUTION_NOT_ALLOWED", message: "Ticket is not active" } },
    };
  }
  return null;
}

const setSolutionRoute = createRoute({
  method: "post",
  path: "/api/tickets/{id}/solution",
  tags: ["Solution"],
  summary: "Mark a comment as accepted solution",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Solution set" },
    400: { description: "Invalid ticket ID or payload" },
    403: { description: "Ticket ownership required" },
    404: { description: "Ticket or comment not found" },
    409: { description: "Ticket is not active" },
    500: { description: "Solution update failed" },
  },
});

const clearSolutionRoute = createRoute({
  method: "delete",
  path: "/api/tickets/{id}/solution",
  tags: ["Solution"],
  summary: "Clear accepted solution from ticket",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Solution cleared" },
    400: { description: "Invalid ticket ID" },
    403: { description: "Ticket ownership required" },
    404: { description: "Ticket not found" },
    409: { description: "Ticket is not active" },
    500: { description: "Clear solution failed" },
  },
});

ticketSolutionRouter.openapi(setSolutionRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }
  const parsed = solutionSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_SOLUTION", message: "A valid Comment is required" } },
      400,
    );
  }

  const session = c.get("forumSession");
  const result = await setSolution({
    ticketId,
    commentId: parsed.data.commentId,
    authorId: session.user.id,
  });
  const commonError = handleSolutionCommonError(result);
  if (commonError) {
    return c.json(commonError.body, commonError.status);
  }
  if (result.kind === "comment-not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "comment-redacted" || result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_UPDATE_FAILED", message: "Solution could not be recorded" } },
      500,
    );
  }

  return c.json({ ticket: result.ticket });
});

ticketSolutionRouter.openapi(clearSolutionRoute, async (c) => {
  const ticketId = c.req.param("id");
  if (!isValidUuid(ticketId)) {
    return c.json(invalidTicketIdError, 400);
  }
  const session = c.get("forumSession");
  const result = await clearSolution({ ticketId, authorId: session.user.id });

  const commonError = handleSolutionCommonError(result);
  if (commonError) {
    return c.json(commonError.body, commonError.status);
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_CLEAR_FAILED", message: "Solution could not be cleared" } },
      500,
    );
  }
  return c.json({ ticket: result.ticket });
});

export default ticketSolutionRouter;
