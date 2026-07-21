import { auth, type AuthSession } from "@c2i_forum/auth";
import { isJuniaEmail } from "@c2i_forum/auth/policy";
import { db } from "@c2i_forum/db";
import { ticket, ticketStatusValues, type TicketStatus } from "@c2i_forum/db/schema/ticket";
import { comment } from "@c2i_forum/db/schema/comment";
import { ticketStatusHistory } from "@c2i_forum/db/schema/ticket-status-history";
import { category } from "@c2i_forum/db/schema/category";
import { image } from "@c2i_forum/db/schema/image";
import { user, userRoleValues } from "@c2i_forum/db/schema/auth";
import { moderationAudit } from "@c2i_forum/db/schema/moderation-audit";
import { report, reportReasonValues } from "@c2i_forum/db/schema/report";
import { env } from "@c2i_forum/env/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { initLogger } from "evlog";
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { evlog, type EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import {
  extractImageReferences,
  getImageStorage,
  IMAGE_URL_TTL_SECONDS,
  imageObjectKey,
  isAllowedImageType,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_CONTENT,
  QUARANTINE_TTL_MS,
  validateAndSanitizeImage,
} from "./images";

initLogger({
  env: { service: "c2i_forum-server" },
});

const identifyUser = createAuthMiddleware(auth as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});
const categorySlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
});
const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined);
const ticketStatusSchema = z.enum(ticketStatusValues);
const ticketListQuerySchema = z.object({
  status: ticketStatusSchema.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  search: z.string().trim().max(200).optional(),
  cursor: z.string().min(1).optional(),
  mine: z.boolean().default(false),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const unsafeMarkdownPattern = /<\s*\/?\s*[a-z][^>]*>|\[[^\]]*\]\(\s*(?:javascript|data):/i;
const markdownBodySchema = z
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
const moderationHoldTerms = ["bitch", "fuck", "shit", "merde", "connard", "pute"] as const;
function normalizeModerationText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();
}
function shouldHoldContent(value: string) {
  const normalized = normalizeModerationText(value);
  return moderationHoldTerms.some((term) =>
    new RegExp(`(?:^|[^a-z])${term}(?:$|[^a-z])`).test(normalized),
  );
}
const reportRateWindowMs = 60_000;
const reportRateLimit = 10;
const reportRateLedger = new Map<string, { startedAt: number; count: number }>();
const ticketCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: markdownBodySchema,
  categorySlug: z.string().trim().min(1).max(80),
});
const commentCreateSchema = z.object({
  body: markdownBodySchema,
});
const imageAuthorizeSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().refine(isAllowedImageType, {
    message: "Image type is not allowed",
  }),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});
const reportReasonSchema = z.enum(reportReasonValues);
const reportCreateSchema = z
  .object({
    ticketId: z.string().uuid().optional(),
    commentId: z.string().uuid().optional(),
    reason: reportReasonSchema,
    detail: z.string().trim().max(2_000).nullable().optional(),
  })
  .refine((value) => Boolean(value.ticketId) !== Boolean(value.commentId), {
    message: "Exactly one report target is required",
  });
const moderationDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "REMOVED"] as const),
  reason: z.string().trim().max(500).nullable().optional(),
});
const reportResolutionSchema = moderationDecisionSchema;
const commentUpdateSchema = commentCreateSchema;
const roleUpdateSchema = z.object({
  role: z.enum(userRoleValues),
});
const solutionSchema = z.object({
  commentId: z.string().uuid(),
});
const statusChangeSchema = z.object({
  status: ticketStatusSchema,
});
const allowedStatusTransitions: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED"],
  RESOLVED: ["CLOSED", "OPEN", "IN_PROGRESS"],
  CLOSED: ["OPEN", "IN_PROGRESS"],
};
const ticketCursorSchema = z.object({
  updatedAt: z.string().datetime(),
  id: z.string().uuid(),
});

type TicketRecord = typeof ticket.$inferSelect;
type CommentRecord = typeof comment.$inferSelect;
type SerializedComment = {
  id: string;
  body: string;
  isSolution: boolean;
  moderationStatus: string;
  moderationMessage: string | null;
  isRedacted: boolean;
  isAuthor: boolean;
  createdAt: Date;
  updatedAt: Date;
  author: { name: string; role: string };
  images: SerializedImage[];
};
type SerializedImage = {
  id: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  originalName: string;
  expiresIn: number;
};
function serializeComment(record: {
  comment: CommentRecord;
  author: { name: string; role: string };
  isAuthor?: boolean;
}): SerializedComment {
  return {
    id: record.comment.id,
    body: record.comment.isRedacted ? "[REDACTED]" : record.comment.body,
    moderationStatus: record.comment.moderationStatus,
    moderationMessage: record.comment.moderationMessage,
    isSolution: record.comment.isSolution,
    isRedacted: record.comment.isRedacted,
    isAuthor: record.isAuthor ?? false,
    createdAt: record.comment.createdAt,
    updatedAt: record.comment.updatedAt,
    author: record.author,
    images: [],
  };
}

function encodeTicketCursor(record: Pick<TicketRecord, "updatedAt" | "id">) {
  return btoa(JSON.stringify({ updatedAt: record.updatedAt.toISOString(), id: record.id }))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function decodeTicketCursor(value: string) {
  try {
    const padded = value
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const parsed = ticketCursorSchema.safeParse(JSON.parse(atob(padded)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function serializeTicket(record: {
  ticket: TicketRecord;
  author: { name: string; role: string };
  category: { id: string; name: string; slug: string; description: string | null };
  comments?: SerializedComment[];
  images?: SerializedImage[];
  isAuthor?: boolean;
  repliesCount?: number;
}) {
  return {
    id: record.ticket.id,
    title: record.ticket.title,
    body: record.ticket.body,
    status: record.ticket.status,
    moderationMessage: record.ticket.moderationMessage,
    moderationStatus: record.ticket.moderationStatus,
    createdAt: record.ticket.createdAt,
    updatedAt: record.ticket.updatedAt,
    author: record.author,
    isAuthor: record.isAuthor ?? false,
    category: record.category,
    images: record.images ?? [],
    contentReferences: record.images?.map((item) => item.id) ?? [],
    comments: record.comments ?? [],
    repliesCount: record.repliesCount ?? record.comments?.length ?? 0,
  };
}

const ticketSelection = {
  ticket: {
    id: ticket.id,
    title: ticket.title,
    body: ticket.body,
    authorId: ticket.authorId,
    categoryId: ticket.categoryId,
    status: ticket.status,
    isVisible: ticket.isVisible,
    moderationStatus: ticket.moderationStatus,
    moderationMessage: ticket.moderationMessage,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  },
  author: {
    name: user.name,
    role: user.role,
  },
  category: {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
  },
  repliesCount: sql<number>`(
    SELECT count(*)::int
    FROM ${comment}
    WHERE ${comment.ticketId} = ${ticket.id}
  )`,
};
const commentSelection = {
  comment: {
    id: comment.id,
    ticketId: comment.ticketId,
    authorId: comment.authorId,
    body: comment.body,
    isSolution: comment.isSolution,
    moderationStatus: comment.moderationStatus,
    moderationMessage: comment.moderationMessage,
    isRedacted: comment.isRedacted,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  },
  author: {
    name: user.name,
    role: user.role,
  },
};
async function serializeImage(record: typeof image.$inferSelect): Promise<SerializedImage | null> {
  if (record.width === null || record.height === null) return null;
  return {
    id: record.id,
    url: await getImageStorage().createDownloadUrl(record.objectKey),
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    originalName: record.originalName,
    expiresIn: IMAGE_URL_TTL_SECONDS,
  };
}

async function findAttachedTicketImages(ticketId: string) {
  const rows = await db
    .select()
    .from(image)
    .where(
      and(eq(image.ticketId, ticketId), eq(image.status, "ATTACHED"), eq(image.isVisible, true)),
    )
    .orderBy(asc(image.createdAt), asc(image.id));
  const serialized = await Promise.all(rows.map(serializeImage));
  return serialized.filter((value): value is SerializedImage => value !== null);
}
async function findAttachedCommentImages(commentId: string) {
  const rows = await db
    .select()
    .from(image)
    .where(
      and(eq(image.commentId, commentId), eq(image.status, "ATTACHED"), eq(image.isVisible, true)),
    )
    .orderBy(asc(image.createdAt), asc(image.id));
  const serialized = await Promise.all(rows.map(serializeImage));
  return serialized.filter((value): value is SerializedImage => value !== null);
}
async function revokeAttachedImages(parent: "ticketId" | "commentId", parentId: string) {
  const rows = await db
    .select({ id: image.id, objectKey: image.objectKey })
    .from(image)
    .where(and(eq(image[parent], parentId), eq(image.status, "ATTACHED")));
  if (rows.length === 0) return;
  await Promise.all(rows.map((row) => getImageStorage().delete(row.objectKey)));
  await db
    .update(image)
    .set({ isVisible: false })
    .where(
      inArray(
        image.id,
        rows.map((row) => row.id),
      ),
    );
}

async function findVisibleTicket(id: string, viewerId: string, viewerRole: string) {
  const isAdmin = viewerRole === "ADMIN";
  const [row] = await db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(
      and(
        eq(ticket.id, id),
        isAdmin
          ? or(eq(ticket.isVisible, true), ne(ticket.moderationStatus, "APPROVED"))
          : or(
              and(eq(ticket.isVisible, true), eq(ticket.moderationStatus, "APPROVED")),
              eq(ticket.authorId, viewerId),
            ),
      ),
    )
    .limit(1);

  if (!row) return null;

  const comments = await db
    .select(commentSelection)
    .from(comment)
    .innerJoin(user, eq(comment.authorId, user.id))
    .where(
      and(
        eq(comment.ticketId, id),
        isAdmin
          ? sql`true`
          : or(
              eq(comment.moderationStatus, "APPROVED"),
              eq(comment.authorId, viewerId),
              eq(comment.isRedacted, true),
            ),
      ),
    )
    .orderBy(asc(comment.createdAt), asc(comment.id));

  return {
    ...row,
    comments: await Promise.all(
      comments.map(async (record) => ({
        ...serializeComment({ ...record, isAuthor: record.comment.authorId === viewerId }),
        images: record.comment.isRedacted ? [] : await findAttachedCommentImages(record.comment.id),
      })),
    ),
    images: await findAttachedTicketImages(id),
  };
}

type CategoryRecord = typeof category.$inferSelect;

function serializeCategory(record: CategoryRecord) {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    description: record.description,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & {
    role: string;
  };
};

type AppVariables = EvlogVariables["Variables"] & {
  forumSession: ForumSession;
};

const app = new Hono<{ Variables: AppVariables }>();
const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      },
      401,
    );
  }

  const [currentUser] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!currentUser) {
    return c.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      },
      401,
    );
  }

  c.set("forumSession", {
    ...session,
    user: {
      ...session.user,
      ...currentUser,
    },
  });
  await next();
};
function isStaffRole(role: string) {
  return role === "ADMIN" || role === "TECHNICIAN";
}

function isAdminRole(role: string) {
  return role === "ADMIN";
}

function serializeReport(record: {
  report: typeof report.$inferSelect;
  reporter: { name: string; role: string };
  resolver?: { name: string; role: string } | null;
}) {
  return {
    id: record.report.id,
    target: record.report.ticketId
      ? { type: "TICKET" as const, id: record.report.ticketId }
      : { type: "COMMENT" as const, id: record.report.commentId },
    reason: record.report.reason,
    detail: record.report.detail,
    status: record.report.status,
    resolution: record.report.resolution,
    reporter: record.reporter,
    resolver: record.resolver ?? null,
    createdAt: record.report.createdAt,
    updatedAt: record.report.updatedAt,
    resolvedAt: record.report.resolvedAt,
  };
}

app.use(evlog());
app.use("*", async (c, next) => {
  await identifyUser(c.get("log"), c.req.raw.headers, c.req.path);
  await next();
});

app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);
app.use("/api/images", requireForumSession);
app.use("/api/images/*", requireForumSession);
async function getOwnedImageReferences(ids: string[], uploaderId: string) {
  if (ids.length === 0) return { rows: [], error: null as string | null };
  const rows = await db
    .select()
    .from(image)
    .where(
      and(
        inArray(image.id, ids),
        eq(image.uploaderId, uploaderId),
        eq(image.status, "QUARANTINED"),
        eq(image.isVisible, true),
        gt(image.expiresAt, new Date()),
        isNull(image.ticketId),
        isNull(image.commentId),
      ),
    );
  if (rows.length !== ids.length) {
    return { rows: [], error: "Images are missing, expired, or owned by another user" };
  }
  if (rows.some((row) => row.width === null || row.height === null)) {
    return { rows: [], error: "Images must finish processing before attachment" };
  }
  return { rows, error: null as string | null };
}

async function cleanupQuarantinedImages(now = new Date()) {
  const rows = await db
    .select({ id: image.id, objectKey: image.objectKey })
    .from(image)
    .where(and(eq(image.status, "QUARANTINED"), lt(image.expiresAt, now)));
  if (rows.length === 0) return 0;
  const storage = getImageStorage();
  await Promise.all(rows.map((row) => storage.delete(row.objectKey)));
  await db.delete(image).where(
    inArray(
      image.id,
      rows.map((row) => row.id),
    ),
  );
  return rows.length;
}
if (env.NODE_ENV === "production") {
  setInterval(
    () => {
      void cleanupQuarantinedImages().catch((error: unknown) => {
        console.error("IMAGE_CLEANUP_ERROR", error);
      });
    },
    60 * 60 * 1000,
  );
}

app.post("/api/images/authorize", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = imageAuthorizeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_IMAGE", message: "Image metadata is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const id = crypto.randomUUID();
  const objectKey = imageObjectKey(id);
  const expiresAt = new Date(Date.now() + QUARANTINE_TTL_MS);
  try {
    await db.insert(image).values({
      id,
      uploaderId: session.user.id,
      objectKey,
      originalName: parsed.data.fileName,
      mimeType: parsed.data.contentType,
      size: parsed.data.size,
      expiresAt,
    });
    const uploadUrl = await getImageStorage().createUploadUrl(
      objectKey,
      parsed.data.contentType,
      parsed.data.size,
    );
    return c.json(
      {
        image: {
          id,
          status: "QUARANTINED",
          objectKey,
          expiresAt,
          maxSize: MAX_IMAGE_BYTES,
        },
        upload: {
          url: uploadUrl,
          method: "PUT",
          headers: { "content-type": parsed.data.contentType },
          expiresIn: 15 * 60,
        },
      },
      201,
    );
  } catch {
    await db.delete(image).where(eq(image.id, id));
    return c.json(
      { error: { code: "IMAGE_STORAGE_UNAVAILABLE", message: "Image upload is unavailable" } },
      503,
    );
  }
});

app.post("/api/images/:id/complete", async (c) => {
  const id = c.req.param("id");
  if (!z.string().uuid().safeParse(id).success) {
    return c.json(
      { error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  const [record] = await db
    .select()
    .from(image)
    .where(and(eq(image.id, id), eq(image.uploaderId, session.user.id)));
  if (!record || record.status !== "QUARANTINED" || record.expiresAt <= new Date()) {
    return c.json(
      { error: { code: "IMAGE_NOT_FOUND", message: "Image upload was not found" } },
      404,
    );
  }

  try {
    const storage = getImageStorage();
    const head = await storage.head(record.objectKey);
    if (head.contentLength > MAX_IMAGE_BYTES || head.contentLength !== record.size) {
      throw new Error("Image object size does not match authorization");
    }
    const object = await storage.get(record.objectKey);
    const sanitized = await validateAndSanitizeImage(object, record.mimeType);
    await storage.put(record.objectKey, {
      body: sanitized.body,
      contentType: sanitized.contentType,
      contentLength: sanitized.body.byteLength,
    });
    const [completed] = await db
      .update(image)
      .set({
        size: sanitized.body.byteLength,
        width: sanitized.width,
        height: sanitized.height,
      })
      .where(eq(image.id, id))
      .returning();
    return c.json({
      image: completed
        ? {
            id: completed.id,
            status: completed.status,
            mimeType: completed.mimeType,
            size: completed.size,
            width: completed.width,
            height: completed.height,
          }
        : null,
    });
  } catch {
    await getImageStorage()
      .delete(record.objectKey)
      .catch(() => undefined);
    await db.delete(image).where(eq(image.id, id));
    return c.json(
      { error: { code: "INVALID_IMAGE_CONTENT", message: "Image content could not be accepted" } },
      400,
    );
  }
});

app.get("/api/images/:id/url", async (c) => {
  const id = c.req.param("id");
  if (!z.string().uuid().safeParse(id).success) {
    return c.json(
      { error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" } },
      400,
    );
  }
  const [record] = await db
    .select()
    .from(image)
    .where(and(eq(image.id, id), eq(image.status, "ATTACHED"), eq(image.isVisible, true)));
  if (!record) {
    return c.json({ error: { code: "IMAGE_NOT_FOUND", message: "Image was not found" } }, 404);
  }
  const viewer = c.get("forumSession").user;
  const canViewModerated = viewer.role === "ADMIN" || record.uploaderId === viewer.id;
  if (record.ticketId) {
    const [parent] = await db
      .select({
        isVisible: ticket.isVisible,
        moderationStatus: ticket.moderationStatus,
      })
      .from(ticket)
      .where(eq(ticket.id, record.ticketId));
    if (
      !parent ||
      !parent.isVisible ||
      (parent.moderationStatus !== "APPROVED" && !canViewModerated)
    ) {
      return c.json({ error: { code: "IMAGE_NOT_FOUND", message: "Image was not found" } }, 404);
    }
  }
  if (record.commentId) {
    const [parent] = await db
      .select({
        isRedacted: comment.isRedacted,
        moderationStatus: comment.moderationStatus,
        ticketVisible: ticket.isVisible,
      })
      .from(comment)
      .innerJoin(ticket, eq(comment.ticketId, ticket.id))
      .where(eq(comment.id, record.commentId));
    if (
      !parent ||
      parent.isRedacted ||
      !parent.ticketVisible ||
      (parent.moderationStatus !== "APPROVED" && !canViewModerated)
    ) {
      return c.json({ error: { code: "IMAGE_NOT_FOUND", message: "Image was not found" } }, 404);
    }
  }
  return c.json({
    url: await getImageStorage().createDownloadUrl(record.objectKey),
    expiresIn: IMAGE_URL_TTL_SECONDS,
  });
});

app.post("/api/internal/images/cleanup", async (c) => {
  const expectedToken = env.ADMIN_BOOTSTRAP_TOKEN ?? env.BETTER_AUTH_SECRET;
  if (c.req.header("x-bootstrap-token") !== expectedToken) {
    return c.json(
      { error: { code: "BOOTSTRAP_TOKEN_INVALID", message: "Cleanup authorization failed" } },
      401,
    );
  }
  return c.json({ deleted: await cleanupQuarantinedImages() });
});
app.post("/api/bootstrap/admin", async (c) => {
  const expectedToken = env.ADMIN_BOOTSTRAP_TOKEN ?? env.BETTER_AUTH_SECRET;
  if (c.req.header("x-bootstrap-token") !== expectedToken) {
    return c.json(
      {
        error: {
          code: "BOOTSTRAP_TOKEN_INVALID",
          message: "Bootstrap authorization failed",
        },
      },
      401,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const parsed = z.object({ email: z.string().email() }).safeParse(body);
  if (!parsed.success || !isJuniaEmail(parsed.data.email)) {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const admin = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(22062026)`);

    const adminResult = await tx
      .select({ adminCount: count() })
      .from(user)
      .where(eq(user.role, "ADMIN"));
    if (Number(adminResult[0]?.adminCount ?? 0) > 0) {
      return null;
    }

    const target = await tx.query.user.findFirst({
      where: eq(user.email, parsed.data.email.toLowerCase()),
    });
    if (!target) {
      return undefined;
    }

    const [promoted] = await tx
      .update(user)
      .set({ role: "ADMIN", updatedAt: new Date() })
      .where(eq(user.id, target.id))
      .returning({ id: user.id, email: user.email, role: user.role });

    return promoted;
  });

  if (admin === null) {
    return c.json(
      {
        error: {
          code: "ADMIN_ALREADY_BOOTSTRAPPED",
          message: "The first Admin is already established",
        },
      },
      409,
    );
  }
  if (!admin) {
    return c.json(
      {
        error: {
          code: "USER_NOT_FOUND",
          message: "The requested User does not exist",
        },
      },
      404,
    );
  }

  return c.json({ admin }, 200);
});

app.use("/api/forum/*", requireForumSession);
app.use("/api/tickets", requireForumSession);
app.use("/api/tickets/*", requireForumSession);
app.use("/api/admin", requireForumSession);
app.use("/api/admin/*", requireForumSession);

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.get("/api/forum/session", (c) => {
  const session = c.get("forumSession");

  return c.json({
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role ?? "STUDENT",
    },
    session: {
      expiresAt: session.session.expiresAt,
    },
  });
});
app.get("/api/admin/users", async (c) => {
  if (c.get("forumSession").user.role !== "ADMIN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }

  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    })
    .from(user)
    .orderBy(asc(user.name), asc(user.email), asc(user.id));

  return c.json({ users });
});

app.patch("/api/admin/users/:id/role", async (c) => {
  if (c.get("forumSession").user.role !== "ADMIN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }

  const userId = c.req.param("id");
  if (!userId.trim()) {
    return c.json(
      { error: { code: "INVALID_USER_ID", message: "User identifier is invalid" } },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = roleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_ROLE", message: "User role is invalid" } }, 400);
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(22062027)`);
    const [target] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!target) return { kind: "not-found" as const };
    if (target.role === parsed.data.role) return { kind: "unchanged" as const };

    if (target.role === "ADMIN" && parsed.data.role !== "ADMIN") {
      const [adminCount] = await tx
        .select({ count: count() })
        .from(user)
        .where(eq(user.role, "ADMIN"));
      if (Number(adminCount?.count ?? 0) <= 1) return { kind: "final-admin" as const };
    }

    const [updated] = await tx
      .update(user)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      });
    return updated ? { kind: "updated" as const, user: updated } : { kind: "failed" as const };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "USER_NOT_FOUND", message: "User was not found" } }, 404);
  }
  if (result.kind === "unchanged") {
    return c.json(
      { error: { code: "ROLE_UNCHANGED", message: "User already has that role" } },
      409,
    );
  }
  if (result.kind === "final-admin") {
    return c.json(
      { error: { code: "FINAL_ADMIN_PROTECTED", message: "The final Admin cannot be demoted" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "ROLE_UPDATE_FAILED", message: "User role could not be updated" } },
      500,
    );
  }

  return c.json({ user: result.user });
});
app.get("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const includeArchived = c.req.query("includeArchived") === "true";
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";

  if (includeArchived && !isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }

  const rows = includeArchived
    ? await db.select().from(category).orderBy(asc(category.name), asc(category.slug))
    : await db
        .select()
        .from(category)
        .where(eq(category.isActive, true))
        .orderBy(asc(category.name), asc(category.slug));

  return c.json({ categories: rows.map(serializeCategory) });
});

app.post("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = categoryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name, slug, and description are invalid",
        },
      },
      400,
    );
  }
  if (!categorySlugPattern.test(parsed.data.slug)) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const duplicate = await db.query.category.findFirst({
    where: eq(category.slug, parsed.data.slug),
  });
  if (duplicate) {
    return c.json(
      {
        error: {
          code: "DUPLICATE_SLUG",
          message: "Category slug is already in use",
        },
      },
      409,
    );
  }

  try {
    const [created] = await db
      .insert(category)
      .values({
        name: parsed.data.name,
        slug: parsed.data.slug,
        description: parsed.data.description ?? null,
      })
      .returning();
    if (!created) {
      return c.json(
        {
          error: {
            code: "CATEGORY_CREATE_FAILED",
            message: "Category could not be created",
          },
        },
        500,
      );
    }

    return c.json({ category: serializeCategory(created) }, 201);
  } catch {
    return c.json(
      {
        error: {
          code: "DUPLICATE_SLUG",
          message: "Category slug is already in use",
        },
      },
      409,
    );
  }
});

app.patch("/api/forum/categories/:slug", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = categoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name or description is invalid",
        },
      },
      400,
    );
  }

  const existing = await db.query.category.findFirst({
    where: eq(category.slug, c.req.param("slug")),
  });
  if (!existing) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }

  const [updated] = await db
    .update(category)
    .set({
      ...(parsed.data.name === undefined ? {} : { name: parsed.data.name }),
      ...(parsed.data.description === undefined
        ? {}
        : { description: parsed.data.description ?? null }),
      updatedAt: new Date(),
    })
    .where(eq(category.slug, existing.slug))
    .returning();
  if (!updated) {
    return c.json(
      {
        error: {
          code: "CATEGORY_UPDATE_FAILED",
          message: "Category could not be updated",
        },
      },
      500,
    );
  }

  return c.json({ category: serializeCategory(updated) });
});

app.post("/api/forum/categories/:slug/archive", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const existing = await db.query.category.findFirst({
    where: eq(category.slug, c.req.param("slug")),
  });
  if (!existing) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }

  const [archived] = await db
    .update(category)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(category.slug, existing.slug))
    .returning();
  if (!archived) {
    return c.json(
      {
        error: {
          code: "CATEGORY_ARCHIVE_FAILED",
          message: "Category could not be archived",
        },
      },
      500,
    );
  }

  return c.json({ category: serializeCategory(archived) });
});

app.post("/api/forum/reports", async (c) => {
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = reportCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: { code: "INVALID_REPORT", message: "Report target, reason, and detail are invalid" },
      },
      400,
    );
  }
  const targetKey = `${parsed.data.ticketId ? "TICKET" : "COMMENT"}:${parsed.data.ticketId ?? parsed.data.commentId}`;
  const rateKey = `${session.user.id}:${targetKey}`;
  const now = Date.now();
  const rate = reportRateLedger.get(rateKey);
  if (!rate || now - rate.startedAt >= reportRateWindowMs) {
    reportRateLedger.set(rateKey, { startedAt: now, count: 1 });
  } else if (rate.count >= reportRateLimit) {
    return c.json(
      { error: { code: "RATE_LIMITED", message: "Report submission rate limit reached" } },
      429,
    );
  } else {
    rate.count += 1;
  }
  const duplicate = await db.query.report.findFirst({
    where: and(
      eq(report.reporterId, session.user.id),
      parsed.data.ticketId
        ? eq(report.ticketId, parsed.data.ticketId)
        : eq(report.commentId, parsed.data.commentId!),
      eq(report.status, "OPEN"),
    ),
  });
  if (duplicate) {
    return c.json(
      {
        error: {
          code: "DUPLICATE_REPORT",
          message: "An open report already exists for this target",
        },
      },
      409,
    );
  }
  const targetExists = parsed.data.ticketId
    ? await db.query.ticket.findFirst({ where: eq(ticket.id, parsed.data.ticketId) })
    : await db.query.comment.findFirst({ where: eq(comment.id, parsed.data.commentId!) });
  if (!targetExists) {
    return c.json(
      { error: { code: "REPORT_TARGET_NOT_FOUND", message: "Report target was not found" } },
      404,
    );
  }
  if (parsed.data.commentId) {
    const targetComment = await db.query.comment.findFirst({
      where: eq(comment.id, parsed.data.commentId),
    });
    if (!targetComment) {
      return c.json(
        { error: { code: "REPORT_TARGET_NOT_FOUND", message: "Report target was not found" } },
        404,
      );
    }
  }
  const [created] = await db
    .insert(report)
    .values({
      reporterId: session.user.id,
      ticketId: parsed.data.ticketId ?? null,
      commentId: parsed.data.commentId ?? null,
      reason: parsed.data.reason,
      detail: parsed.data.detail ?? null,
    })
    .returning();
  if (!created) {
    return c.json(
      { error: { code: "REPORT_CREATE_FAILED", message: "Report could not be created" } },
      500,
    );
  }
  return c.json(
    {
      report: serializeReport({
        report: created,
        reporter: { name: session.user.name, role: session.user.role },
      }),
    },
    201,
  );
});

app.get("/api/admin/moderation", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const [pendingTickets, pendingComments, openReports] = await Promise.all([
    db
      .select(ticketSelection)
      .from(ticket)
      .innerJoin(user, eq(ticket.authorId, user.id))
      .innerJoin(category, eq(ticket.categoryId, category.id))
      .where(eq(ticket.moderationStatus, "PENDING"))
      .orderBy(asc(ticket.createdAt), asc(ticket.id)),
    db
      .select(commentSelection)
      .from(comment)
      .innerJoin(user, eq(comment.authorId, user.id))
      .where(eq(comment.moderationStatus, "PENDING"))
      .orderBy(asc(comment.createdAt), asc(comment.id)),
    db
      .select({
        report,
        reporter: { name: user.name, role: user.role },
      })
      .from(report)
      .innerJoin(user, eq(report.reporterId, user.id))
      .where(eq(report.status, "OPEN"))
      .orderBy(asc(report.createdAt), asc(report.id)),
  ]);
  const reports = await Promise.all(
    openReports.map(async (record) => {
      const targetPreview = record.report.ticketId
        ? await db
            .select({ title: ticket.title, body: ticket.body })
            .from(ticket)
            .where(eq(ticket.id, record.report.ticketId))
            .then((rows) => rows[0] ?? null)
        : await db
            .select({ body: comment.body })
            .from(comment)
            .where(eq(comment.id, record.report.commentId!))
            .then((rows) => rows[0] ?? null);
      return { ...serializeReport(record), targetPreview };
    }),
  );
  return c.json({
    tickets: pendingTickets.map((record) => serializeTicket(record)),
    comments: pendingComments.map((record) =>
      serializeComment({ ...record, isAuthor: record.comment.authorId === session.user.id }),
    ),
    reports,
  });
});

app.get("/api/admin/moderation/audit", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const rows = await db
    .select({
      audit: moderationAudit,
      actor: { id: user.id, name: user.name, role: user.role },
    })
    .from(moderationAudit)
    .innerJoin(user, eq(moderationAudit.actorId, user.id))
    .orderBy(desc(moderationAudit.createdAt), desc(moderationAudit.id))
    .limit(200);
  return c.json({
    audit: rows.map(({ audit, actor }) => ({
      ...audit,
      actor,
    })),
  });
});

app.post("/api/admin/moderation/:targetType/:id/decision", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const targetType = c.req.param("targetType").toUpperCase();
  const targetId = c.req.param("id");
  if (
    !["TICKET", "COMMENT"].includes(targetType) ||
    !z.string().uuid().safeParse(targetId).success
  ) {
    return c.json(
      { error: { code: "INVALID_MODERATION_TARGET", message: "Moderation target is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = moderationDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_MODERATION_DECISION", message: "Moderation decision is invalid" } },
      400,
    );
  }
  const decision = parsed.data.decision;
  const isApproved = decision === "APPROVED";
  const status =
    decision === "APPROVED" ? "APPROVED" : decision === "REJECTED" ? "REJECTED" : "REMOVED";
  const action =
    decision === "APPROVED"
      ? "APPROVED"
      : decision === "REJECTED"
        ? "REJECTED"
        : targetType === "TICKET"
          ? "SOFT_HIDDEN"
          : "SOFT_REMOVED";
  const moderationMessage =
    decision === "REJECTED" ? "Content was rejected by moderation policy." : null;
  const result = await db.transaction(async (tx) => {
    if (targetType === "TICKET") {
      const [updated] = await tx
        .update(ticket)
        .set({
          moderationStatus: status,
          moderationMessage,
          isVisible: isApproved,
          updatedAt: new Date(),
        })
        .where(and(eq(ticket.id, targetId), eq(ticket.moderationStatus, "PENDING")))
        .returning();
      if (!updated) return null;
      await tx.update(image).set({ isVisible: isApproved }).where(eq(image.ticketId, targetId));
      await tx.insert(moderationAudit).values({
        targetType: "TICKET",
        targetId,
        action,
        actorId: session.user.id,
        reason: parsed.data.reason ?? moderationMessage,
      });
      return { type: "TICKET" as const, updated };
    }
    const [updated] = await tx
      .update(comment)
      .set({
        moderationStatus: status,
        moderationMessage,
        isRedacted: decision === "REMOVED",
        updatedAt: new Date(),
      })
      .where(and(eq(comment.id, targetId), eq(comment.moderationStatus, "PENDING")))
      .returning();
    if (!updated) return null;
    await tx.update(image).set({ isVisible: isApproved }).where(eq(image.commentId, targetId));
    await tx
      .update(ticket)
      .set({ updatedAt: new Date() })
      .where(
        eq(
          ticket.id,
          sql`(SELECT ${comment.ticketId} FROM ${comment} WHERE ${comment.id} = ${targetId})`,
        ),
      );
    await tx.insert(moderationAudit).values({
      targetType: "COMMENT",
      targetId,
      action,
      actorId: session.user.id,
      reason: parsed.data.reason ?? moderationMessage,
    });
    return { type: "COMMENT" as const, updated };
  });
  if (!result) {
    return c.json(
      {
        error: { code: "MODERATION_TARGET_NOT_FOUND", message: "Moderation target was not found" },
      },
      404,
    );
  }
  if (!isApproved) {
    await revokeAttachedImages(targetType === "TICKET" ? "ticketId" : "commentId", targetId);
  }
  return c.json({ decision, target: { type: result.type, id: targetId } });
});

app.patch("/api/admin/reports/:id", async (c) => {
  const session = c.get("forumSession");
  if (!isAdminRole(session.user.role)) {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }
  const reportId = c.req.param("id");
  if (!z.string().uuid().safeParse(reportId).success) {
    return c.json(
      { error: { code: "INVALID_REPORT_ID", message: "Report identifier is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = reportResolutionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_REPORT_RESOLUTION", message: "Report resolution is invalid" } },
      400,
    );
  }
  const existing = await db.query.report.findFirst({ where: eq(report.id, reportId) });
  if (!existing) {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }
  const shouldModerateTarget = parsed.data.decision !== "REJECTED";
  const moderationStatus = parsed.data.decision === "APPROVED" ? "APPROVED" : "REMOVED";
  const result = await db.transaction(async (tx) => {
    if (shouldModerateTarget && existing.ticketId) {
      await tx
        .update(ticket)
        .set({
          moderationStatus,
          moderationMessage: null,
          isVisible: parsed.data.decision === "APPROVED",
          updatedAt: new Date(),
        })
        .where(eq(ticket.id, existing.ticketId));
      await tx
        .update(image)
        .set({ isVisible: parsed.data.decision === "APPROVED" })
        .where(eq(image.ticketId, existing.ticketId));
    } else if (shouldModerateTarget && existing.commentId) {
      await tx
        .update(comment)
        .set({
          moderationStatus,
          moderationMessage: null,
          isRedacted: parsed.data.decision === "REMOVED",
          updatedAt: new Date(),
        })
        .where(eq(comment.id, existing.commentId));
      await tx
        .update(ticket)
        .set({ updatedAt: new Date() })
        .where(
          eq(
            ticket.id,
            sql`(SELECT ${comment.ticketId} FROM ${comment} WHERE ${comment.id} = ${existing.commentId})`,
          ),
        );
      await tx
        .update(image)
        .set({ isVisible: parsed.data.decision === "APPROVED" })
        .where(eq(image.commentId, existing.commentId));
    }
    const [updated] = await tx
      .update(report)
      .set({
        status: parsed.data.decision === "REJECTED" ? "REJECTED" : "RESOLVED",
        resolution: parsed.data.reason ?? parsed.data.decision,
        resolvedById: session.user.id,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(report.id, reportId))
      .returning();
    const targetId = existing.ticketId ?? existing.commentId;
    if (targetId && shouldModerateTarget) {
      await tx.insert(moderationAudit).values({
        targetType: existing.ticketId ? "TICKET" : "COMMENT",
        targetId,
        action:
          parsed.data.decision === "APPROVED"
            ? "APPROVED"
            : existing.ticketId
              ? "SOFT_HIDDEN"
              : "SOFT_REMOVED",
        actorId: session.user.id,
        reason: parsed.data.reason ?? null,
      });
    }
    return updated ? { updated, targetId, shouldRevoke: parsed.data.decision === "REMOVED" } : null;
  });
  if (!result) {
    return c.json({ error: { code: "REPORT_NOT_FOUND", message: "Report was not found" } }, 404);
  }
  if (result.shouldRevoke && result.targetId) {
    await revokeAttachedImages(existing.ticketId ? "ticketId" : "commentId", result.targetId);
  }
  return c.json({ report: result.updated });
});

app.post("/api/tickets", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }

  const parsed = ticketCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET",
          message: "Ticket title, body, and Category are invalid",
        },
      },
      400,
    );
  }
  if (!categorySlugPattern.test(parsed.data.categorySlug)) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const selectedCategory = await db.query.category.findFirst({
    where: eq(category.slug, parsed.data.categorySlug),
  });
  if (!selectedCategory) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }
  if (!selectedCategory.isActive) {
    return c.json(
      {
        error: {
          code: "CATEGORY_INACTIVE",
          message: "Category is archived",
        },
      },
      409,
    );
  }

  const session = c.get("forumSession");
  const imageReferences = extractImageReferences(parsed.data.body);
  if (imageReferences.error) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.error } },
      400,
    );
  }
  if (imageReferences.ids.length > MAX_IMAGES_PER_CONTENT) {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: "A Ticket may contain at most five Images",
        },
      },
      400,
    );
  }
  const ownedImages = await getOwnedImageReferences(
    imageReferences.ids,
    c.get("forumSession").user.id,
  );
  if (ownedImages.error) {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: ownedImages.error } }, 400);
  }
  const isHeld = shouldHoldContent(`${parsed.data.title}\n${parsed.data.body}`);
  try {
    const result = await db.transaction(async (tx) => {
      const [activeCategory] = await tx
        .update(category)
        .set({ isActive: true })
        .where(and(eq(category.id, selectedCategory.id), eq(category.isActive, true)))
        .returning({ id: category.id });
      if (!activeCategory) return { kind: "inactive" as const };

      const [created] = await tx
        .insert(ticket)
        .values({
          title: parsed.data.title,
          body: parsed.data.body,
          authorId: session.user.id,
          categoryId: activeCategory.id,
          moderationStatus: isHeld ? "PENDING" : "APPROVED",
          moderationMessage: isHeld ? "Content is pending moderation review." : null,
        })
        .returning();
      if (!created) throw new Error("Ticket insert returned no row");
      if (imageReferences.ids.length > 0) {
        await tx
          .update(image)
          .set({
            ticketId: created.id,
            status: "ATTACHED",
            attachedAt: new Date(),
            isVisible: !isHeld,
          })
          .where(
            and(
              inArray(image.id, imageReferences.ids),
              eq(image.uploaderId, session.user.id),
              isNull(image.ticketId),
              isNull(image.commentId),
            ),
          );
      }
      if (isHeld) {
        await tx.insert(moderationAudit).values({
          targetType: "TICKET",
          targetId: created.id,
          action: "HELD",
          actorId: session.user.id,
          reason: "Automated policy review",
        });
      }
      return { kind: "created" as const, created };
    });
    if (result.kind === "inactive") {
      return c.json(
        {
          error: {
            code: "CATEGORY_INACTIVE",
            message: "Category is archived",
          },
        },
        409,
      );
    }
    const created = result.created;
    if (!created) {
      return c.json(
        {
          error: {
            code: "TICKET_CREATE_FAILED",
            message: "Ticket could not be created",
          },
        },
        500,
      );
    }

    return c.json(
      {
        ticket: serializeTicket({
          ticket: created,
          author: {
            name: session.user.name,
            role: session.user.role,
          },
          category: {
            id: selectedCategory.id,
            name: selectedCategory.name,
            slug: selectedCategory.slug,
            description: selectedCategory.description,
          },
        }),
      },
      201,
    );
  } catch {
    return c.json(
      {
        error: {
          code: "TICKET_CREATE_FAILED",
          message: "Ticket could not be created",
        },
      },
      500,
    );
  }
});
app.post("/api/tickets/:id/comments", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = commentCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const imageReferences = extractImageReferences(parsed.data.body);
  if (imageReferences.error) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.error } },
      400,
    );
  }
  if (imageReferences.ids.length > MAX_IMAGES_PER_CONTENT) {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: "A Comment may contain at most five Images",
        },
      },
      400,
    );
  }
  const isHeld = shouldHoldContent(parsed.data.body);
  const ownedImages = await getOwnedImageReferences(
    imageReferences.ids,
    c.get("forumSession").user.id,
  );
  if (ownedImages.error) {
    return c.json({ error: { code: "INVALID_IMAGE_REFERENCE", message: ownedImages.error } }, 400);
  }
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.status === "CLOSED") return { kind: "closed" as const };

    const [created] = await tx
      .insert(comment)
      .values({
        ticketId,
        authorId: session.user.id,
        body: parsed.data.body,
        moderationStatus: isHeld ? "PENDING" : "APPROVED",
        moderationMessage: isHeld ? "Content is pending moderation review." : null,
      })
      .returning();
    if (!created) return { kind: "failed" as const };
    if (imageReferences.ids.length > 0) {
      await tx
        .update(image)
        .set({
          commentId: created.id,
          isVisible: !isHeld,
          status: "ATTACHED",
          attachedAt: new Date(),
        })
        .where(
          and(
            inArray(image.id, imageReferences.ids),
            eq(image.uploaderId, session.user.id),
            isNull(image.ticketId),
            isNull(image.commentId),
          ),
        );
    }
    if (isHeld) {
      await tx.insert(moderationAudit).values({
        targetType: "COMMENT",
        targetId: created.id,
        action: "HELD",
        actorId: session.user.id,
        reason: "Automated policy review",
      });
    }

    const now = new Date();
    const nextStatus =
      current.status === "OPEN" && isStaff && !isHeld ? "IN_PROGRESS" : current.status;
    await tx
      .update(ticket)
      .set({ status: nextStatus, updatedAt: now })
      .where(eq(ticket.id, ticketId));
    if (nextStatus !== current.status) {
      await tx.insert(ticketStatusHistory).values({
        ticketId,
        fromStatus: current.status,
        toStatus: nextStatus,
        changedById: session.user.id,
      });
    }
    return { kind: "created" as const, comment: created, status: nextStatus };
  });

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

app.patch("/api/tickets/:id/comments/:commentId", async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (
    !z.string().uuid().safeParse(ticketId).success ||
    !z.string().uuid().safeParse(commentId).success
  ) {
    return c.json(
      { error: { code: "INVALID_COMMENT_ID", message: "Comment identifier is invalid" } },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = commentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_COMMENT", message: "Comment body is invalid" } }, 400);
  }

  const session = c.get("forumSession");
  const imageReferences = extractImageReferences(parsed.data.body);
  if (imageReferences.error) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: imageReferences.error } },
      400,
    );
  }
  if (imageReferences.ids.length > MAX_IMAGES_PER_CONTENT) {
    return c.json(
      {
        error: {
          code: "IMAGE_LIMIT_EXCEEDED",
          message: "A Comment may contain at most five Images",
        },
      },
      400,
    );
  }
  const referencedImages = await db
    .select()
    .from(image)
    .where(
      and(
        inArray(image.id, imageReferences.ids),
        eq(image.uploaderId, session.user.id),
        eq(image.isVisible, true),
        or(
          and(
            eq(image.status, "QUARANTINED"),
            isNull(image.ticketId),
            gt(image.expiresAt, new Date()),
            isNull(image.commentId),
          ),
          and(eq(image.status, "ATTACHED"), eq(image.commentId, commentId)),
        ),
      ),
    );
  if (referencedImages.length !== imageReferences.ids.length) {
    return c.json(
      { error: { code: "INVALID_IMAGE_REFERENCE", message: "Image reference is invalid" } },
      400,
    );
  }
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [currentTicket] = await tx
      .select({ status: ticket.status, isVisible: ticket.isVisible })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    const [currentComment] = await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, commentId), eq(comment.ticketId, ticketId)))
      .limit(1);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };
    const detachCondition =
      imageReferences.ids.length > 0 ? notInArray(image.id, imageReferences.ids) : undefined;
    await tx
      .update(image)
      .set({
        commentId: null,
        status: "QUARANTINED",
        attachedAt: null,
        expiresAt: new Date(Date.now() + QUARANTINE_TTL_MS),
      })
      .where(and(eq(image.commentId, commentId), ...(detachCondition ? [detachCondition] : [])));
    if (imageReferences.ids.length > 0) {
      await tx
        .update(image)
        .set({ commentId, status: "ATTACHED", attachedAt: new Date() })
        .where(
          and(
            inArray(image.id, imageReferences.ids),
            eq(image.uploaderId, session.user.id),
            or(isNull(image.ticketId), eq(image.commentId, commentId)),
          ),
        );
    }

    const [updated] = await tx
      .update(comment)
      .set({ body: parsed.data.body, updatedAt: new Date() })
      .where(eq(comment.id, commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, ticketId));
    return updated ? { kind: "updated" as const, comment: updated } : { kind: "failed" as const };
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

  return c.json({
    comment: serializeComment({
      comment: result.comment,
      author: { name: session.user.name, role: session.user.role },
      isAuthor: true,
    }),
  });
});

app.delete("/api/tickets/:id/comments/:commentId", async (c) => {
  const ticketId = c.req.param("id");
  const commentId = c.req.param("commentId");
  if (
    !z.string().uuid().safeParse(ticketId).success ||
    !z.string().uuid().safeParse(commentId).success
  ) {
    return c.json(
      { error: { code: "INVALID_COMMENT_ID", message: "Comment identifier is invalid" } },
      400,
    );
  }

  const session = c.get("forumSession");
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [currentTicket] = await tx
      .select({ status: ticket.status, isVisible: ticket.isVisible })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    const [currentComment] = await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, commentId), eq(comment.ticketId, ticketId)))
      .limit(1);
    if (!currentTicket || !currentTicket.isVisible || !currentComment) {
      return { kind: "not-found" as const };
    }
    if (currentTicket.status === "CLOSED") return { kind: "closed" as const };
    if (currentComment.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (currentComment.isRedacted) return { kind: "redacted" as const };
    if (currentComment.isSolution) return { kind: "solution-protected" as const };

    const [redacted] = await tx
      .update(comment)
      .set({ body: "[REDACTED]", isRedacted: true, updatedAt: new Date() })
      .where(eq(comment.id, commentId))
      .returning();
    await tx.update(ticket).set({ updatedAt: new Date() }).where(eq(ticket.id, ticketId));
    return redacted ? { kind: "deleted" as const, comment: redacted } : { kind: "failed" as const };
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

  return c.json({
    comment: serializeComment({
      comment: result.comment,
      author: { name: session.user.name, role: session.user.role },
      isAuthor: true,
    }),
  });
});
app.post("/api/tickets/:id/status", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  if (session.user.role !== "ADMIN" && session.user.role !== "TECHNICIAN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = statusChangeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_STATUS", message: "Ticket status is invalid" } }, 400);
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({ id: ticket.id, status: ticket.status, isVisible: ticket.isVisible })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.status === parsed.data.status) return { kind: "unchanged" as const };
    if (!allowedStatusTransitions[current.status].includes(parsed.data.status)) {
      return { kind: "invalid-transition" as const };
    }

    const now = new Date();
    const [updated] = await tx
      .update(ticket)
      .set({ status: parsed.data.status, updatedAt: now })
      .where(and(eq(ticket.id, ticketId), eq(ticket.status, current.status)))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    if (!updated) return { kind: "failed" as const };
    await tx.insert(ticketStatusHistory).values({
      ticketId,
      fromStatus: current.status,
      toStatus: parsed.data.status,
      changedById: session.user.id,
    });
    return { kind: "updated" as const, ticket: updated };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "unchanged") {
    return c.json(
      { error: { code: "STATUS_UNCHANGED", message: "Ticket already has that status" } },
      409,
    );
  }
  if (result.kind === "invalid-transition") {
    return c.json(
      { error: { code: "INVALID_STATUS_TRANSITION", message: "Status transition is not allowed" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "STATUS_UPDATE_FAILED", message: "Ticket status could not be updated" } },
      500,
    );
  }

  return c.json({ ticket: result.ticket });
});

app.get("/api/tickets/:id/status-history", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  if (session.user.role !== "ADMIN" && session.user.role !== "TECHNICIAN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Staff access required" } }, 403);
  }

  const [currentTicket] = await db
    .select({ id: ticket.id })
    .from(ticket)
    .where(eq(ticket.id, ticketId))
    .limit(1);
  if (!currentTicket) {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }

  const rows = await db
    .select({
      id: ticketStatusHistory.id,
      fromStatus: ticketStatusHistory.fromStatus,
      toStatus: ticketStatusHistory.toStatus,
      createdAt: ticketStatusHistory.createdAt,
      changedBy: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    })
    .from(ticketStatusHistory)
    .innerJoin(user, eq(ticketStatusHistory.changedById, user.id))
    .where(eq(ticketStatusHistory.ticketId, ticketId))
    .orderBy(asc(ticketStatusHistory.createdAt), asc(ticketStatusHistory.id));

  return c.json({ history: rows });
});
app.post("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = solutionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: { code: "INVALID_SOLUTION", message: "A valid Comment is required" } },
      400,
    );
  }

  const session = c.get("forumSession");
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") {
      return { kind: "inactive" as const };
    }

    const [target] = await tx
      .select()
      .from(comment)
      .where(and(eq(comment.id, parsed.data.commentId), eq(comment.ticketId, ticketId)))
      .limit(1);
    if (!target) return { kind: "comment-not-found" as const };
    if (target.isRedacted) return { kind: "comment-redacted" as const };
    if (current.status === "RESOLVED") {
      const [activeSolution] = await tx
        .select({ id: comment.id })
        .from(comment)
        .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)))
        .limit(1);
      if (!activeSolution) return { kind: "inactive" as const };
    } else if (current.status !== "OPEN" && current.status !== "IN_PROGRESS") {
      return { kind: "inactive" as const };
    }

    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)));
    const [solution] = await tx
      .update(comment)
      .set({ isSolution: true, updatedAt: now })
      .where(eq(comment.id, target.id))
      .returning();
    const [updatedTicket] = await tx
      .update(ticket)
      .set({ status: "RESOLVED", updatedAt: now })
      .where(and(eq(ticket.id, ticketId), eq(ticket.status, current.status)))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    if (!solution || !updatedTicket) return { kind: "failed" as const };
    if (current.status !== "RESOLVED") {
      await tx.insert(ticketStatusHistory).values({
        ticketId,
        fromStatus: current.status,
        toStatus: "RESOLVED",
        changedById: session.user.id,
      });
    }
    return { kind: "updated" as const, ticket: updatedTicket };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Ticket ownership required" } }, 403);
  }
  if (result.kind === "inactive") {
    return c.json(
      { error: { code: "SOLUTION_NOT_ALLOWED", message: "Ticket is not active" } },
      409,
    );
  }
  if (result.kind === "comment-not-found") {
    return c.json({ error: { code: "COMMENT_NOT_FOUND", message: "Comment was not found" } }, 404);
  }
  if (result.kind === "comment-redacted") {
    return c.json(
      { error: { code: "SOLUTION_UPDATE_FAILED", message: "Solution could not be recorded" } },
      500,
    );
  }

  return c.json({ ticket: result.ticket });
});

app.delete("/api/tickets/:id/solution", async (c) => {
  const ticketId = c.req.param("id");
  if (!z.string().uuid().safeParse(ticketId).success) {
    return c.json(
      { error: { code: "INVALID_TICKET_ID", message: "Ticket identifier is invalid" } },
      400,
    );
  }
  const session = c.get("forumSession");
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT ${ticket.id} FROM ${ticket} WHERE ${ticket.id} = ${ticketId} FOR UPDATE`,
    );
    const [current] = await tx
      .select({
        id: ticket.id,
        authorId: ticket.authorId,
        status: ticket.status,
        isVisible: ticket.isVisible,
      })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    if (!current || !current.isVisible) return { kind: "not-found" as const };
    if (current.authorId !== session.user.id) return { kind: "forbidden" as const };
    if (current.status === "CLOSED") {
      return { kind: "inactive" as const };
    }
    const now = new Date();
    await tx
      .update(comment)
      .set({ isSolution: false, updatedAt: now })
      .where(and(eq(comment.ticketId, ticketId), eq(comment.isSolution, true)));
    const [updatedTicket] = await tx
      .update(ticket)
      .set({ updatedAt: now })
      .where(eq(ticket.id, ticketId))
      .returning({ id: ticket.id, status: ticket.status, updatedAt: ticket.updatedAt });
    return updatedTicket
      ? { kind: "cleared" as const, ticket: updatedTicket }
      : { kind: "failed" as const };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "TICKET_NOT_FOUND", message: "Ticket was not found" } }, 404);
  }
  if (result.kind === "forbidden") {
    return c.json({ error: { code: "FORBIDDEN", message: "Ticket ownership required" } }, 403);
  }
  if (result.kind === "inactive") {
    return c.json(
      { error: { code: "SOLUTION_NOT_ALLOWED", message: "Ticket is not active" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "SOLUTION_CLEAR_FAILED", message: "Solution could not be cleared" } },
      500,
    );
  }
  return c.json({ ticket: result.ticket });
});
app.get("/api/tickets", async (c) => {
  const parsed = ticketListQuerySchema.safeParse({
    status: c.req.query("status") || undefined,
    category: c.req.query("category") || undefined,
    search: c.req.query("search") || undefined,
    mine: c.req.query("mine") === "true",
    cursor: c.req.query("cursor") || undefined,
    limit: c.req.query("limit") || undefined,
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
    const search = `%${parsed.data.search}%`;
    conditions.push(or(ilike(ticket.title, search), ilike(ticket.body, search))!);
  }
  if (cursor) {
    conditions.push(
      or(
        lt(ticket.updatedAt, new Date(cursor.updatedAt)),
        and(eq(ticket.updatedAt, new Date(cursor.updatedAt)), lt(ticket.id, cursor.id)),
      )!,
    );
  }

  const rows = await db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(and(...conditions))
    .orderBy(desc(ticket.updatedAt), desc(ticket.id))
    .limit(parsed.data.limit + 1);

  const hasNextPage = rows.length > parsed.data.limit;
  if (hasNextPage) rows.pop();
  const last = rows.at(-1);

  return c.json({
    tickets: rows.map(serializeTicket),
    nextCursor: hasNextPage && last ? encodeTicketCursor(last.ticket) : null,
  });
});

app.get("/api/tickets/:id", async (c) => {
  const id = c.req.param("id");
  if (!z.string().uuid().safeParse(id).success) {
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
  const row = await findVisibleTicket(id, viewer.id, viewer.role);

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
app.get("/", (c) => {
  return c.text("OK");
});

export default app;
