import { extractImageReferences, isAllowedImageType, MAX_IMAGE_BYTES } from "./image-service";
import { reportReasonValues } from "@c2i_forum/db/schema/report";
import { ticketStatusValues, type TicketStatus } from "@c2i_forum/db/schema/ticket";
import { userRoleValues } from "@c2i_forum/db/schema/auth";
import { z } from "zod";

export { moderationHoldTerms, normalizeModerationText, shouldHoldContent } from "./abuse-config";

export const categorySlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categoryIconSchema = z.string().trim().min(1).max(64).regex(categorySlugPattern);
export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  icon: categoryIconSchema.default("folders"),
});
export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    icon: categoryIconSchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.description !== undefined || value.icon !== undefined,
  );
export const ticketStatusSchema = z.enum(ticketStatusValues);
export const ticketListQuerySchema = z.object({
  status: ticketStatusSchema.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  search: z.string().trim().max(200).optional(),
  cursor: z.string().min(1).optional(),
  mine: z.boolean().default(false),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  page: z.coerce.number().int().min(1).default(1),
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
    ticketId: z.uuid().optional(),
    commentId: z.uuid().optional(),
    reason: reportReasonSchema,
    detail: z.string().trim().max(2_000).nullable().optional(),
  })
  .refine((value) => Boolean(value.ticketId) !== Boolean(value.commentId), {
    message: "Exactly one report target is required",
  });
export const moderationDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REDACTED", "DELETED"] as const),
  reason: z.string().trim().max(500).nullable().optional(),
});
export const reportResolutionSchema = moderationDecisionSchema;
export const commentUpdateSchema = commentCreateSchema;
export const roleUpdateSchema = z.object({
  role: z.enum(userRoleValues),
});
export const solutionSchema = z.object({
  commentId: z.uuid(),
});
export const statusChangeSchema = z.object({
  status: ticketStatusSchema,
});
export const allowedStatusTransitions = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
} satisfies Record<TicketStatus, readonly TicketStatus[]>;
export const ticketCursorSchema = z.object({
  updatedAt: z.iso.datetime(),
  id: z.uuid(),
});
export const commentCursorSchema = z.object({
  createdAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{1,6}Z$/),
  id: z.uuid(),
});

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  icon: z.string(),
  isActive: z.boolean(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});

export const categoriesResponseSchema = z.object({
  categories: z.array(categorySchema),
});

export const categoryResponseSchema = z.object({
  category: categorySchema,
});
