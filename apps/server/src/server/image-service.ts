import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { image } from "@c2i_forum/db/schema/image";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { and, asc, eq, gt, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import { z } from "zod";
import {
  extractImageReferences,
  getImageStorage,
  IMAGE_URL_TTL_SECONDS,
  imageObjectKey,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_CONTENT,
  QUARANTINE_TTL_MS,
  type AllowedImageType,
  validateAndSanitizeImage,
} from "../images";

type ImageTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type ImageAuthorizationInput = {
  uploaderId: string;
  fileName: string;
  contentType: AllowedImageType;
  size: number;
};

export type ImageAuthorization = {
  image: {
    id: string;
    status: "QUARANTINED";
    objectKey: string;
    expiresAt: Date;
    maxSize: number;
  };
  upload: {
    url: string;
    method: "PUT";
    headers: { "content-type": AllowedImageType };
    expiresIn: number;
  };
};

export async function authorizeImage(
  input: ImageAuthorizationInput,
): Promise<
  { kind: "authorized"; authorization: ImageAuthorization } | { kind: "storage-unavailable" }
> {
  const id = crypto.randomUUID();
  const objectKey = imageObjectKey(id);
  const expiresAt = new Date(Date.now() + QUARANTINE_TTL_MS);

  try {
    await db.insert(image).values({
      id,
      uploaderId: input.uploaderId,
      objectKey,
      originalName: input.fileName,
      mimeType: input.contentType,
      size: input.size,
      expiresAt,
    });
    const uploadUrl = await getImageStorage().createUploadUrl(
      objectKey,
      input.contentType,
      input.size,
    );
    return {
      kind: "authorized",
      authorization: {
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
          headers: { "content-type": input.contentType },
          expiresIn: 15 * 60,
        },
      },
    };
  } catch (error) {
    console.error("[IMAGE_AUTHORIZE_ERROR]", error);
    await db
      .delete(image)
      .where(eq(image.id, id))
      .catch(() => undefined);
    return { kind: "storage-unavailable" };
  }
}

export async function completeImage(input: { id: string; uploaderId: string }) {
  const [record] = await db
    .select()
    .from(image)
    .where(and(eq(image.id, input.id), eq(image.uploaderId, input.uploaderId)));
  if (!record || record.status !== "QUARANTINED" || record.expiresAt <= new Date()) {
    return { kind: "not-found" as const };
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
      .where(eq(image.id, input.id))
      .returning();
    return {
      kind: "completed" as const,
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
    };
  } catch {
    await getImageStorage()
      .delete(record.objectKey)
      .catch(() => undefined);
    await db.delete(image).where(eq(image.id, input.id));
    return { kind: "invalid-content" as const };
  }
}

export function parseContentImageReferences(markdown: string, contentName: "Ticket" | "Comment") {
  const references = extractImageReferences(markdown);
  if (references.error) {
    return { kind: "invalid" as const, message: references.error };
  }
  if (references.ids.length > MAX_IMAGES_PER_CONTENT) {
    return {
      kind: "limit-exceeded" as const,
      message: `A ${contentName} may contain at most five Images`,
    };
  }
  return { kind: "valid" as const, ids: references.ids };
}

export async function validateOwnedImageReferences(ids: string[], uploaderId: string) {
  if (ids.length === 0) return null;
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
  if (rows.length !== ids.length) return "Images are missing, expired, or owned by another user";
  if (rows.some((row) => row.width === null || row.height === null))
    return "Images must finish processing before attachment";
  return null;
}

type ImageAttachmentInput = {
  ids: string[];
  parentId: string;
  uploaderId: string;
  isVisible: boolean;
};

async function attachImages(
  tx: ImageTransaction,
  parent: ImageParent,
  input: ImageAttachmentInput,
) {
  if (input.ids.length === 0) return;
  await tx
    .update(image)
    .set({
      [parent]: input.parentId,
      status: "ATTACHED",
      attachedAt: new Date(),
      isVisible: input.isVisible,
    })
    .where(
      and(
        inArray(image.id, input.ids),
        eq(image.uploaderId, input.uploaderId),
        isNull(image.ticketId),
        isNull(image.commentId),
      ),
    );
}

export function attachImagesToTicket(
  tx: ImageTransaction,
  input: {
    ids: string[];
    ticketId: string;
    uploaderId: string;
    isVisible: boolean;
  },
) {
  return attachImages(tx, "ticketId", { ...input, parentId: input.ticketId });
}

export async function validateCommentImageReferences(
  ids: string[],
  uploaderId: string,
  commentId: string,
) {
  if (ids.length === 0) return null;
  const rows = await db
    .select({ id: image.id })
    .from(image)
    .where(
      and(
        inArray(image.id, ids),
        eq(image.uploaderId, uploaderId),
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
  return rows.length === ids.length ? null : "Image reference is invalid";
}

export function attachImagesToComment(
  tx: ImageTransaction,
  input: {
    ids: string[];
    commentId: string;
    uploaderId: string;
    isVisible: boolean;
  },
) {
  return attachImages(tx, "commentId", { ...input, parentId: input.commentId });
}

export async function replaceCommentImages(
  tx: ImageTransaction,
  input: {
    ids: string[];
    commentId: string;
    uploaderId: string;
  },
) {
  const detachCondition = input.ids.length > 0 ? notInArray(image.id, input.ids) : undefined;
  await tx
    .update(image)
    .set({
      commentId: null,
      status: "QUARANTINED",
      attachedAt: null,
      expiresAt: new Date(Date.now() + QUARANTINE_TTL_MS),
    })
    .where(
      and(eq(image.commentId, input.commentId), ...(detachCondition ? [detachCondition] : [])),
    );
  if (input.ids.length === 0) return;
  await tx
    .update(image)
    .set({ commentId: input.commentId, status: "ATTACHED", attachedAt: new Date() })
    .where(
      and(
        inArray(image.id, input.ids),
        eq(image.uploaderId, input.uploaderId),
        or(isNull(image.ticketId), eq(image.commentId, input.commentId)),
      ),
    );
}

export type ImageParent = "ticketId" | "commentId";

export type SerializedImage = {
  id: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  originalName: string;
  expiresIn: number;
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

async function findAttachedImages(parent: ImageParent, parentId: string) {
  const rows = await db
    .select()
    .from(image)
    .where(
      and(eq(image[parent], parentId), eq(image.status, "ATTACHED"), eq(image.isVisible, true)),
    )
    .orderBy(asc(image.createdAt), asc(image.id));
  const serialized = await Promise.all(rows.map(serializeImage));
  return serialized.filter((value): value is SerializedImage => value !== null);
}

export async function findAttachedTicketImages(ticketId: string) {
  return findAttachedImages("ticketId", ticketId);
}

export async function findAttachedCommentImagesByCommentId(commentIds: string[]) {
  const uniqueCommentIds = [...new Set(commentIds)];
  const imagesByCommentId = new Map<string, SerializedImage[]>();
  if (uniqueCommentIds.length === 0) return imagesByCommentId;

  const rows = await db
    .select()
    .from(image)
    .where(
      and(
        inArray(image.commentId, uniqueCommentIds),
        eq(image.status, "ATTACHED"),
        eq(image.isVisible, true),
      ),
    )
    .orderBy(asc(image.createdAt), asc(image.id));
  const serialized = await Promise.all(rows.map(serializeImage));

  for (let index = 0; index < rows.length; index += 1) {
    const imageRecord = rows[index];
    const imageValue = serialized[index];
    if (!imageRecord?.commentId || !imageValue) continue;
    const values = imagesByCommentId.get(imageRecord.commentId) ?? [];
    values.push(imageValue);
    imagesByCommentId.set(imageRecord.commentId, values);
  }

  return imagesByCommentId;
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

async function findSignedImageUrl(input: {
  id: string;
  viewerId: string;
  viewerRole: string;
  download?: boolean;
}): Promise<{ kind: "not-found" } | { kind: "found"; url: string; expiresIn: number }> {
  if (!z.uuid().safeParse(input.id).success) {
    return { kind: "not-found" };
  }

  const cacheKey = `${input.id}:${input.viewerId}:${input.download ? "dl" : "vw"}`;
  const isTest = process.env.NODE_ENV === "test";
  const cached = isTest ? undefined : signedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      kind: "found",
      url: cached.url,
      expiresIn: Math.max(1, Math.floor((cached.expiresAt - Date.now()) / 1000)),
    };
  }

  const [record] = await db
    .select()
    .from(image)
    .where(and(eq(image.id, input.id), eq(image.status, "ATTACHED"), eq(image.isVisible, true)));
  if (!record) return { kind: "not-found" };

  const canViewModerated = input.viewerRole === "ADMIN" || record.uploaderId === input.viewerId;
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
      return { kind: "not-found" };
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
      return { kind: "not-found" };
    }
  }

  const url = await getImageStorage().createDownloadUrl(
    record.objectKey,
    input.download ? record.originalName : undefined,
  );
  // Cache for URL TTL minus 60 second buffer
  signedUrlCache.set(cacheKey, {
    url,
    expiresAt: Date.now() + (IMAGE_URL_TTL_SECONDS - 60) * 1000,
  });

  return {
    kind: "found",
    url,
    expiresIn: IMAGE_URL_TTL_SECONDS,
  };
}

export { findSignedImageUrl as getImageUrl };

export async function setAttachedImagesVisibility(
  tx: ImageTransaction,
  parent: ImageParent,
  parentId: string,
  isVisible: boolean,
) {
  await tx.update(image).set({ isVisible }).where(eq(image[parent], parentId));
}

export async function revokeAttachedImages(parent: ImageParent, parentId: string) {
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

export async function cleanupQuarantinedImages(now = new Date()) {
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
