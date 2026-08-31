import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { comment } from "@c2i_forum/db/schema/comment";
import { category } from "@c2i_forum/db/schema/category";
import { report } from "@c2i_forum/db/schema/report";
import { user } from "@c2i_forum/db/schema/auth";
import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";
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

export function serializeComment({
  comment: c,
  author,
  isAuthor = false,
}: {
  comment: CommentRecord;
  author: { name: string; role: string };
  isAuthor?: boolean;
}): SerializedComment {
  return {
    id: c.id,
    body: c.isRedacted ? "[REDACTED]" : c.body,
    moderationStatus: c.moderationStatus,
    moderationMessage: c.moderationMessage,
    isSolution: c.isSolution,
    isRedacted: c.isRedacted,
    isAuthor,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    author,
    images: [],
  };
}

const encodeCursor = <T>(data: T) => Buffer.from(JSON.stringify(data)).toString("base64url");
const decodeCursor = <T>(val: string, schema: z.ZodType<T>): T | null => {
  try {
    const res = schema.safeParse(JSON.parse(Buffer.from(val, "base64url").toString()));
    return res.success ? res.data : null;
  } catch {
    return null;
  }
};

export const encodeTicketCursor = (r: Pick<TicketRecord, "updatedAt" | "id">) =>
  encodeCursor({ updatedAt: r.updatedAt.toISOString(), id: r.id });
export const decodeTicketCursor = (val: string) => decodeCursor(val, ticketCursorSchema);

export const encodeCommentCursor = (r: { cursorCreatedAt: string; id: string }) =>
  encodeCursor({ createdAt: r.cursorCreatedAt, id: r.id });
export const decodeCommentCursor = (val: string) => decodeCursor(val, commentCursorSchema);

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
  const base = {
    id: record.ticket.id,
    title: record.ticket.title,
    bodyExcerpt: markdownExcerpt(record.ticket.body).slice(0, 300),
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

  return options?.isList ? base : { ...base, body: record.ticket.body };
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
  author: { name: user.name, role: user.role },
  category: {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    icon: category.icon,
  },
  repliesCount: sql<number>`(SELECT count(*)::int FROM ${comment} WHERE ${comment.ticketId} = ${ticket.id})`,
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
  author: { name: user.name, role: user.role },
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
    .orderBy(asc(comment.createdAt), asc(comment.id))
    .limit(51);

  const hasNext = comments.length > 50;
  if (hasNext) comments.pop();
  const lastComment = comments.at(-1);

  const visibleCommentIds: string[] = [];
  for (const c of comments) {
    if (!c.comment.isRedacted) {
      visibleCommentIds.push(c.comment.id);
    }
  }
  const [commentImages, ticketImages] = await Promise.all([
    findAttachedCommentImagesByCommentId(visibleCommentIds),
    findAttachedTicketImages(id),
  ]);

  return {
    ...row,
    comments: comments.map((record) => ({
      ...serializeComment({ ...record, isAuthor: record.comment.authorId === viewerId }),
      images: record.comment.isRedacted ? [] : (commentImages.get(record.comment.id) ?? []),
    })),
    images: ticketImages,
    commentsNextCursor:
      hasNext && lastComment
        ? encodeCommentCursor({
            cursorCreatedAt: lastComment.cursorCreatedAt,
            id: lastComment.comment.id,
          })
        : null,
  };
}

export function serializeReport(record: {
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
