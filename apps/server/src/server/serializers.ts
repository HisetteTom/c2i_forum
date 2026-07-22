import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { image } from "@c2i_forum/db/schema/image";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getImageStorage, IMAGE_URL_TTL_SECONDS } from "../images";
import { ticketCursorSchema } from "./schemas";

export type TicketRecord = typeof ticket.$inferSelect;
export type CommentRecord = typeof comment.$inferSelect;
export type SerializedComment = {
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
export type SerializedImage = {
  id: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  originalName: string;
  expiresIn: number;
};
export function serializeComment(record: {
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

export function encodeTicketCursor(record: Pick<TicketRecord, "updatedAt" | "id">) {
  return btoa(JSON.stringify({ updatedAt: record.updatedAt.toISOString(), id: record.id }))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeTicketCursor(value: string) {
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

export function serializeTicket(record: {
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

export const ticketSelection = {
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
export const commentSelection = {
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
export async function serializeImage(
  record: typeof image.$inferSelect,
): Promise<SerializedImage | null> {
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

export async function findAttachedTicketImages(ticketId: string) {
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
export async function findAttachedCommentImages(commentId: string) {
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
export async function revokeAttachedImages(parent: "ticketId" | "commentId", parentId: string) {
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

export async function findVisibleTicket(id: string, viewerId: string, viewerRole: string) {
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

export type CategoryRecord = typeof category.$inferSelect;

export function serializeCategory(record: CategoryRecord) {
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
