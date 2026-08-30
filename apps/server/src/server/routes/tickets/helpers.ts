import { z } from "@hono/zod-openapi";

export const invalidTicketIdError = {
  error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" },
} as const;

export const invalidCommentIdError = {
  error: { code: "INVALID_COMMENT_ID", message: "Ticket or comment identifier is invalid" },
} as const;

export function isValidUuid(id: string): boolean {
  return z.uuid().safeParse(id).success;
}

export function isImageResultError(result: {
  kind: string;
}): result is { kind: "invalid-image-reference" | "image-limit-exceeded"; message?: string } {
  return result.kind === "invalid-image-reference" || result.kind === "image-limit-exceeded";
}

export function handleImageResultError(result: {
  kind: "invalid-image-reference" | "image-limit-exceeded";
  message?: string;
}) {
  if (result.kind === "invalid-image-reference") {
    return {
      status: 400 as const,
      body: {
        error: {
          code: "INVALID_IMAGE_REFERENCE",
          message: result.message ?? "Invalid image reference",
        },
      },
    };
  }
  return {
    status: 400 as const,
    body: {
      error: { code: "IMAGE_LIMIT_EXCEEDED", message: result.message ?? "Image limit exceeded" },
    },
  };
}
