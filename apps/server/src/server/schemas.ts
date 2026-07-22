import { extractImageReferences, isAllowedImageType, MAX_IMAGE_BYTES } from "../images";
import { reportReasonValues } from "@c2i_forum/db/schema/report";
import { ticketStatusValues, type TicketStatus } from "@c2i_forum/db/schema/ticket";
import { userRoleValues } from "@c2i_forum/db/schema/auth";
import { z } from "zod";

export const categorySlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
});
export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined);
export const ticketStatusSchema = z.enum(ticketStatusValues);
export const ticketListQuerySchema = z.object({
  status: ticketStatusSchema.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  search: z.string().trim().max(200).optional(),
  cursor: z.string().min(1).optional(),
  mine: z.boolean().default(false),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const unsafeMarkdownPattern =
  /<!--[\s\S]*?-->|<\s*\/?\s*[a-z][^>]*>|\[[^\]]*\]\(\s*(?:javascript|data|vbscript|file):/i;
export const markdownBodySchema = z
  .string()
  .trim()
  .min(1)
  .max(20_000)
  .refine((value) => !unsafeMarkdownPattern.test(value), {
    message: "Unsafe Markdown is not allowed",
  })
  .refine((value) => extractImageReferences(value).error === null, {
    message: "External image URLs are not allowed",
  });
export const moderationHoldTerms = ["bitch", "fuck", "shit", "merde", "connard", "pute"] as const;
export function normalizeModerationText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
}
export function shouldHoldContent(value: string) {
  const normalized = normalizeModerationText(value);
  return moderationHoldTerms.some((term) =>
    new RegExp(`(?:^|[^a-z])${term}(?:$|[^a-z])`).test(normalized),
  );
}
export const reportRateWindowMs = 60_000;
export const reportRateLimit = 10;
export const reportRateLedger = new Map<string, { startedAt: number; count: number }>();
export const ticketCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: markdownBodySchema,
  categorySlug: z.string().trim().min(1).max(80),
});
export const commentCreateSchema = z.object({
  body: markdownBodySchema,
});
export const imageAuthorizeSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().refine(isAllowedImageType, {
    message: "Image type is not allowed",
  }),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});
export const reportReasonSchema = z.enum(reportReasonValues);
export const reportCreateSchema = z
  .object({
    ticketId: z.string().uuid().optional(),
    commentId: z.string().uuid().optional(),
    reason: reportReasonSchema,
    detail: z.string().trim().max(2_000).nullable().optional(),
  })
  .refine((value) => Boolean(value.ticketId) !== Boolean(value.commentId), {
    message: "Exactly one report target is required",
  });
export const moderationDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "REMOVED"] as const),
  reason: z.string().trim().max(500).nullable().optional(),
});
export const reportResolutionSchema = moderationDecisionSchema;
export const commentUpdateSchema = commentCreateSchema;
export const roleUpdateSchema = z.object({
  role: z.enum(userRoleValues),
});
export const solutionSchema = z.object({
  commentId: z.string().uuid(),
});
export const statusChangeSchema = z.object({
  status: ticketStatusSchema,
});
export const allowedStatusTransitions: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
};
export const ticketCursorSchema = z.object({
  updatedAt: z.string().datetime(),
  id: z.string().uuid(),
});
