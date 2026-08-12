import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import {
  findAttachedCommentImagesByCommentId,
  findAttachedTicketImages,
  type SerializedImage,
} from "./image-service";
import { commentCursorSchema, ticketCursorSchema } from "./schemas";

export type { SerializedImage } from "./image-service";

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

export function encodeCommentCursor(record: { cursorCreatedAt: string; id: string }) {
  return btoa(JSON.stringify({ createdAt: record.cursorCreatedAt, id: record.id }))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeCommentCursor(value: string) {
  try {
    const padded = value
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const parsed = commentCursorSchema.safeParse(JSON.parse(atob(padded)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const markdownImagePattern = /!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/gi;

export function markdownExcerpt(markdown: string) {
  return markdown
    .replace(markdownImagePattern, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|[-*+] |\d+\. )/gm, "")
    .replace(/[>*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function serializeTicket(
  record: {
    ticket: TicketRecord;
    author: { name: string; role: string };
    category: { id: string; name: string; slug: string; description: string | null; icon: string };
    comments?: SerializedComment[];
    commentsNextCursor?: string | null;
    images?: SerializedImage[];
    isAuthor?: boolean;
    repliesCount?: number;
  },
  options?: { isList?: boolean },
) {
  const excerpt = markdownExcerpt(record.ticket.body).slice(0, 300);
  return {
    id: record.ticket.id,
    title: record.ticket.title,
    bodyExcerpt: excerpt,
    ...(options?.isList ? {} : { body: record.ticket.body }),
    status: record.ticket.status,
    assigneeId: record.ticket.assigneeId,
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
    commentsNextCursor: record.commentsNextCursor ?? null,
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
    assigneeId: ticket.assigneeId,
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
    icon: category.icon,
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
export async function findVisibleTicket(
  id: string,
  viewerId: string,
  viewerRole: string,
  commentsCursor?: { createdAt: string; id: string } | null,
) {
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

  const commentConditions = [
    eq(comment.ticketId, id),
    isAdmin
      ? sql`true`
      : or(
          eq(comment.moderationStatus, "APPROVED"),
          eq(comment.authorId, viewerId),
          eq(comment.isRedacted, true),
        ),
  ];
  if (commentsCursor) {
    const cursorCreatedAt = commentsCursor.createdAt.replace("T", " ").replace("Z", "");
    const cursorTimestamp = sql`${sql.param(cursorCreatedAt)}::timestamp`;
    commentConditions.push(
      or(
        sql`${comment.createdAt} > ${cursorTimestamp}`,
        and(
          sql`${comment.createdAt} = ${cursorTimestamp}`,
          sql`${comment.id} > ${commentsCursor.id}`,
        ),
      )!,
    );
  }
  const comments = await db
    .select({
      ...commentSelection,
      cursorCreatedAt: sql<string>`to_char(${comment.createdAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(comment)
    .innerJoin(user, eq(comment.authorId, user.id))
    .where(and(...commentConditions))
    .orderBy(asc(comment.createdAt), asc(comment.id));

  const hasNextCommentsPage = comments.length > 50;
  if (hasNextCommentsPage) comments.pop();
  const lastComment = comments.at(-1);

  const visibleCommentIds: string[] = [];
  for (const record of comments) {
    if (!record.comment.isRedacted) visibleCommentIds.push(record.comment.id);
  }
  const [commentImagesByCommentId, ticketImages] = await Promise.all([
    findAttachedCommentImagesByCommentId(visibleCommentIds),
    findAttachedTicketImages(id),
  ]);

  return {
    ...row,
    comments: comments.map((record) => ({
      ...serializeComment({ ...record, isAuthor: record.comment.authorId === viewerId }),
      images: record.comment.isRedacted
        ? []
        : (commentImagesByCommentId.get(record.comment.id) ?? []),
    })),
    images: ticketImages,
    commentsNextCursor:
      hasNextCommentsPage && lastComment
        ? encodeCommentCursor({
            cursorCreatedAt: lastComment.cursorCreatedAt,
            id: lastComment.comment.id,
          })
        : null,
  };
}
