import { createHmac, timingSafeEqual } from "node:crypto";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { image } from "@c2i_forum/db/schema/image";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { env } from "@c2i_forum/env/server";
import { and, asc, eq, gt, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import sharp from "sharp";
import { z } from "zod";
import { traceCacheGet, traceCachePut } from "./telemetry";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGES_PER_CONTENT = 5;
export const IMAGE_URL_TTL_SECONDS = 60 * 60;
export const QUARANTINE_TTL_MS = 24 * 60 * 60 * 1000;
export const allowedImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type AllowedImageType = (typeof allowedImageTypes)[number];

const formatByMime = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
} as const satisfies Record<AllowedImageType, "jpeg" | "png" | "webp" | "gif">;

export type StoredObject = {
  body: Uint8Array;
  contentType: string;
  contentLength: number;
};

export interface ImageObjectStorage {
  createUploadUrl(
    key: string,
    contentType: AllowedImageType,
    contentLength: number,
    uploaderId?: string,
  ): Promise<string>;
  createDownloadUrl(key: string, downloadName?: string): Promise<string>;
  get(key: string): Promise<StoredObject>;
  put(key: string, object: StoredObject): Promise<void>;
  head(key: string): Promise<{ contentLength: number; contentType?: string }>;
  delete(key: string): Promise<void>;
}

export type ImageTokenAction = "upload" | "read";

export function createImageToken(input: {
  action: ImageTokenAction;
  imageId: string;
  userId?: string;
  expiresAt: number;
}): string {
  const payload = `${input.action}:${input.imageId}:${input.userId ?? ""}:${input.expiresAt}`;
  const hmac = createHmac("sha256", env.BETTER_AUTH_SECRET);
  hmac.update(payload);
  const signature = hmac.digest("hex");
  return `${input.action}.${input.expiresAt}.${signature}`;
}

export function verifyImageToken(input: {
  token: string;
  expectedAction: ImageTokenAction;
  imageId: string;
  userId?: string;
}): boolean {
  try {
    const parts = input.token.split(".");
    if (parts.length !== 3) return false;
    const action = parts[0];
    const expiresAtStr = parts[1];
    const signature = parts[2];
    if (!action || !expiresAtStr || !signature) return false;
    if (action !== input.expectedAction) return false;
    const expiresAt = Number(expiresAtStr);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;

    const payload = `${input.expectedAction}:${input.imageId}:${input.userId ?? ""}:${expiresAt}`;
    const hmac = createHmac("sha256", env.BETTER_AUTH_SECRET);
    hmac.update(payload);
    const expectedSignature = hmac.digest("hex");

    if (signature.length !== expectedSignature.length) return false;
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  } catch {
    return false;
  }
}

export function isInternalEndpoint(endpoint?: string): boolean {
  if (!endpoint) return true;
  try {
    const url = new URL(endpoint);
    return (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "rustfs" ||
      url.hostname.endsWith(".internal") ||
      url.protocol === "http:"
    );
  } catch {
    return true;
  }
}

/* c8 ignore start -- RustFS adapter requires an external object-storage service. */
class S3ImageStorage implements ImageObjectStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  private bucketReady: Promise<void> | undefined;

  constructor() {
    if (!env.RUSTFS_ENDPOINT || !env.RUSTFS_ACCESS_KEY || !env.RUSTFS_SECRET_KEY) {
      throw new Error("RustFS storage is not configured");
    }
    this.bucket = env.RUSTFS_BUCKET;
    this.client = new S3Client({
      endpoint: env.RUSTFS_ENDPOINT,
      region: "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.RUSTFS_ACCESS_KEY,
        secretAccessKey: env.RUSTFS_SECRET_KEY,
      },
    });
  }

  private async ensureBucket() {
    this.bucketReady ??= this.client
      .send(new HeadBucketCommand({ Bucket: this.bucket }))
      .catch(async (cause: unknown) => {
        if (!(cause instanceof S3ServiceException) || cause.$metadata.httpStatusCode !== 404)
          throw cause;
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      })
      .then(() =>
        this.client.send(
          new PutBucketCorsCommand({
            Bucket: this.bucket,
            CORSConfiguration: {
              CORSRules: [
                {
                  AllowedOrigins: [env.CORS_ORIGIN],
                  AllowedMethods: ["PUT", "GET", "HEAD"],
                  AllowedHeaders: ["content-type"],
                  ExposeHeaders: ["ETag"],
                  MaxAgeSeconds: 3600,
                },
              ],
            },
          }),
        ),
      )
      .then(() => undefined);
    await this.bucketReady;
  }

  async createUploadUrl(
    key: string,
    contentType: AllowedImageType,
    contentLength: number,
    uploaderId?: string,
  ) {
    await this.ensureBucket();
    if (isInternalEndpoint(env.RUSTFS_ENDPOINT)) {
      const imageId = key.replace(/^quarantine\//, "");
      const token = createImageToken({
        action: "upload",
        imageId,
        userId: uploaderId,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      return `${env.BETTER_AUTH_URL}/api/images/${imageId}/upload?token=${token}`;
    }
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: contentLength,
      }),
      { expiresIn: 15 * 60 },
    );
  }

  async createDownloadUrl(key: string, downloadName?: string) {
    const safeDownloadName = downloadName
      ?.replace(/[\\/\r\n]/g, "-")
      .replaceAll('"', "'")
      .trim();
    if (isInternalEndpoint(env.RUSTFS_ENDPOINT)) {
      const imageId = key.replace(/^quarantine\//, "");
      const token = createImageToken({
        action: "read",
        imageId,
        expiresAt: Date.now() + IMAGE_URL_TTL_SECONDS * 1000,
      });
      const downloadParam = safeDownloadName
        ? `&download=1&filename=${encodeURIComponent(safeDownloadName)}`
        : "";
      return `${env.BETTER_AUTH_URL}/api/images/${imageId}/content?token=${token}${downloadParam}`;
    }
    const commandParams: ConstructorParameters<typeof GetObjectCommand>[0] = {
      Bucket: this.bucket,
      Key: key,
    };
    if (safeDownloadName) {
      commandParams.ResponseContentDisposition = `attachment; filename="${safeDownloadName}"`;
    }
    return getSignedUrl(this.client, new GetObjectCommand(commandParams), {
      expiresIn: IMAGE_URL_TTL_SECONDS,
    });
  }

  async get(key: string): Promise<StoredObject> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!response.Body) throw new Error("Image object has no body");
    const body = await response.Body.transformToByteArray();
    return {
      body,
      contentType: response.ContentType ?? "application/octet-stream",
      contentLength: Number(response.ContentLength ?? body.byteLength),
    };
  }

  async put(key: string, object: StoredObject) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: object.body,
        ContentType: object.contentType,
        ContentLength: object.contentLength,
      }),
    );
  }

  async head(key: string) {
    const response = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return {
      contentLength: Number(response.ContentLength ?? 0),
      contentType: response.ContentType,
    };
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
/* c8 ignore stop */

class MemoryImageStorage implements ImageObjectStorage {
  private readonly objects = new Map<string, StoredObject>();

  async createUploadUrl(key: string) {
    return `memory://image/${encodeURIComponent(key)}`;
  }

  async createDownloadUrl(key: string, downloadName?: string) {
    try {
      const url = new URL(`memory://image/${encodeURIComponent(key)}`);
      url.searchParams.set("expires-in", String(IMAGE_URL_TTL_SECONDS));
      if (downloadName) url.searchParams.set("download", downloadName);
      return url.toString();
    } catch {
      return "memory://image/invalid";
    }
  }

  async get(key: string) {
    const object = this.objects.get(key);
    if (!object) throw new Error("Image object was not found");
    return object;
  }

  async put(key: string, object: StoredObject) {
    this.objects.set(key, object);
  }

  async head(key: string) {
    const object = await this.get(key);
    return { contentLength: object.contentLength, contentType: object.contentType };
  }

  async delete(key: string) {
    this.objects.delete(key);
  }
}

let storage: ImageObjectStorage | undefined;

/* c8 ignore next -- runtime detection is only used when no test storage is installed. */
function isTestRuntime() {
  return (
    env.NODE_ENV === "test" ||
    process.env.NODE_ENV === "test" ||
    process.env.VITEST === "true" ||
    process.env.VITEST_WORKER_ID !== undefined
  );
}

export function getImageStorage() {
  /* c8 ignore next -- adapter selection is covered through the memory adapter in tests. */
  storage ??=
    env.RUSTFS_ENDPOINT && env.RUSTFS_ACCESS_KEY && env.RUSTFS_SECRET_KEY
      ? new S3ImageStorage()
      : isTestRuntime()
        ? new MemoryImageStorage()
        : new S3ImageStorage();
  return storage;
}

export function setImageStorageForTests(nextStorage?: ImageObjectStorage) {
  /* c8 ignore next -- tests never mutate production configuration. */
  if (env.NODE_ENV === "production") throw new Error("Test storage is unavailable in production");
  storage = nextStorage ?? new MemoryImageStorage();
}

function imageObjectKey(id: string) {
  return `quarantine/${id}`;
}

export function isAllowedImageType(value: string): value is AllowedImageType {
  return (allowedImageTypes as readonly string[]).includes(value);
}

export function extractImageReferences(markdown: string) {
  const references = new Set<string>();
  const emptyIds: string[] = [];
  const externalImagePattern = /!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))/g;
  for (const match of markdown.matchAll(externalImagePattern)) {
    const source = match[1] ?? match[2];
    /* c8 ignore next -- the regex only yields a match when a source exists. */
    if (!source) return { error: "Image reference is invalid", ids: emptyIds };
    if (!source.startsWith("attachment://")) {
      return { error: "External image URLs are not allowed", ids: emptyIds };
    }
    const id = source.slice("attachment://".length);
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return { error: "Image reference is invalid", ids: emptyIds };
    }
    references.add(id);
  }
  return { error: null, ids: [...references] };
}

const MAX_CONCURRENT_SHARP = 4;
let activeSharpCount = 0;
const sharpWaiters: Array<() => void> = [];

async function acquireSharpSlot(): Promise<void> {
  if (activeSharpCount < MAX_CONCURRENT_SHARP) {
    activeSharpCount += 1;
    return;
  }
  return new Promise<void>((resolve) => {
    sharpWaiters.push(() => {
      activeSharpCount += 1;
      resolve();
    });
  });
}

function releaseSharpSlot(): void {
  activeSharpCount -= 1;
  const next = sharpWaiters.shift();
  if (next) {
    next();
  }
}

async function withSharpThrottle<T>(action: () => Promise<T>): Promise<T> {
  await acquireSharpSlot();
  try {
    return await action();
  } finally {
    releaseSharpSlot();
  }
}

async function validateAndSanitizeImage(
  object: StoredObject,
  declaredType: string,
): Promise<{ body: Uint8Array; contentType: AllowedImageType; width: number; height: number }> {
  if (!isAllowedImageType(declaredType)) throw new Error("Image type is not allowed");
  if (object.contentLength > MAX_IMAGE_BYTES || object.body.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds the 10 MB limit");
  }

  return withSharpThrottle(async () => {
    const metadata = await sharp(object.body, { failOn: "error" }).metadata();
    const actualType = metadata.format;
    const format = formatByMime[declaredType];
    if (actualType !== format || !metadata.width || !metadata.height) {
      throw new Error("Image content does not match its declared type");
    }

    const sanitized = await sharp(object.body, { failOn: "error" })
      .rotate()
      .toFormat(format)
      .toBuffer();
    /* c8 ignore next -- sanitizer output is bounded by the input image limit. */
    if (sanitized.byteLength > MAX_IMAGE_BYTES)
      throw new Error("Sanitized image exceeds the 10 MB limit");

    return {
      body: sanitized,
      contentType: declaredType,
      width: metadata.width,
      height: metadata.height,
    };
  });
}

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
      input.uploaderId,
    );
    return {
      kind: "authorized",
      authorization: {
        image: { id, status: "QUARANTINED", objectKey, expiresAt, maxSize: MAX_IMAGE_BYTES },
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
  if (references.error) return { kind: "invalid" as const, message: references.error };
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
  if (rows.some((row) => row.width === null || row.height === null)) {
    return "Images must finish processing before attachment";
  }
  return null;
}

export type ImageParent = "ticketId" | "commentId";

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
  input: { ids: string[]; ticketId: string; uploaderId: string; isVisible: boolean },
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
  input: { ids: string[]; commentId: string; uploaderId: string; isVisible: boolean },
) {
  return attachImages(tx, "commentId", { ...input, parentId: input.commentId });
}

export async function replaceCommentImages(
  tx: ImageTransaction,
  input: { ids: string[]; commentId: string; uploaderId: string },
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

async function isTicketParentVisible(
  ticketId: string,
  canViewModerated: boolean,
): Promise<boolean> {
  const [parent] = await db
    .select({ isVisible: ticket.isVisible, moderationStatus: ticket.moderationStatus })
    .from(ticket)
    .where(eq(ticket.id, ticketId));

  if (!parent || !parent.isVisible) {
    return false;
  }
  return parent.moderationStatus === "APPROVED" || canViewModerated;
}

async function isCommentParentVisible(
  commentId: string,
  canViewModerated: boolean,
): Promise<boolean> {
  const [parent] = await db
    .select({
      isRedacted: comment.isRedacted,
      moderationStatus: comment.moderationStatus,
      ticketVisible: ticket.isVisible,
    })
    .from(comment)
    .innerJoin(ticket, eq(comment.ticketId, ticket.id))
    .where(eq(comment.id, commentId));

  if (!parent || parent.isRedacted || !parent.ticketVisible) {
    return false;
  }
  return parent.moderationStatus === "APPROVED" || canViewModerated;
}

export async function getImageUrl(input: {
  id: string;
  viewerId: string;
  viewerRole: string;
  download?: boolean;
}): Promise<{ kind: "not-found" } | { kind: "found"; url: string; expiresIn: number }> {
  if (!z.uuid().safeParse(input.id).success) return { kind: "not-found" };

  const cacheKey = `${input.id}:${input.viewerId}:${input.download ? "dl" : "vw"}`;
  const isTest = process.env.NODE_ENV === "test";
  const cached = isTest ? undefined : traceCacheGet(cacheKey, () => signedUrlCache.get(cacheKey));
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
    const isVisible = await isTicketParentVisible(record.ticketId, canViewModerated);
    if (!isVisible) return { kind: "not-found" };
  }

  if (record.commentId) {
    const isVisible = await isCommentParentVisible(record.commentId, canViewModerated);
    if (!isVisible) return { kind: "not-found" };
  }

  const url = await getImageStorage().createDownloadUrl(
    record.objectKey,
    input.download ? record.originalName : undefined,
  );
  traceCachePut(cacheKey, () => {
    signedUrlCache.set(cacheKey, {
      url,
      expiresAt: Date.now() + (IMAGE_URL_TTL_SECONDS - 60) * 1000,
    });
  });

  return { kind: "found", url, expiresIn: IMAGE_URL_TTL_SECONDS };
}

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

export async function uploadQuarantinedImageBinary(input: {
  id: string;
  body: Uint8Array;
  contentType: string;
  uploaderId?: string;
  token?: string;
}): Promise<
  | { kind: "ok" }
  | { kind: "not-found" }
  | { kind: "unauthorized" }
  | { kind: "forbidden" }
  | { kind: "too-large" }
  | { kind: "size-mismatch" }
  | { kind: "invalid-type" }
> {
  if (!z.uuid().safeParse(input.id).success) return { kind: "not-found" };
  const [record] = await db.select().from(image).where(eq(image.id, input.id));
  if (!record || record.status !== "QUARANTINED" || record.expiresAt <= new Date()) {
    return { kind: "not-found" };
  }

  if (input.token) {
    const valid =
      verifyImageToken({
        token: input.token,
        expectedAction: "upload",
        imageId: input.id,
        userId: record.uploaderId,
      }) ||
      verifyImageToken({
        token: input.token,
        expectedAction: "upload",
        imageId: input.id,
      });
    if (!valid && input.uploaderId !== record.uploaderId) return { kind: "unauthorized" };
  } else if (input.uploaderId) {
    if (input.uploaderId !== record.uploaderId) return { kind: "forbidden" };
  } else {
    return { kind: "unauthorized" };
  }

  if (input.body.byteLength > MAX_IMAGE_BYTES) return { kind: "too-large" };
  if (input.body.byteLength !== record.size) return { kind: "size-mismatch" };
  if (!isAllowedImageType(input.contentType)) return { kind: "invalid-type" };

  const storage = getImageStorage();
  await storage.put(record.objectKey, {
    body: input.body,
    contentType: input.contentType,
    contentLength: input.body.byteLength,
  });

  return { kind: "ok" };
}

export async function getImageBinaryContent(input: {
  id: string;
  viewerId?: string;
  viewerRole?: string;
  token?: string;
}): Promise<
  | {
      kind: "found";
      body: Uint8Array;
      contentType: string;
      contentLength: number;
      originalName: string;
      status: string;
      id: string;
    }
  | { kind: "not-found" }
  | { kind: "unauthorized" }
> {
  if (!z.uuid().safeParse(input.id).success) return { kind: "not-found" };
  const [record] = await db.select().from(image).where(eq(image.id, input.id));
  if (!record) return { kind: "not-found" };

  if (input.token) {
    const valid = verifyImageToken({
      token: input.token,
      expectedAction: "read",
      imageId: input.id,
    });
    if (!valid) return { kind: "unauthorized" };
  } else if (input.viewerId && input.viewerRole) {
    const canViewModerated = input.viewerRole === "ADMIN" || record.uploaderId === input.viewerId;
    if (record.status === "ATTACHED") {
      if (!record.isVisible) return { kind: "not-found" };
      if (record.ticketId && !(await isTicketParentVisible(record.ticketId, canViewModerated))) {
        return { kind: "not-found" };
      }
      if (record.commentId && !(await isCommentParentVisible(record.commentId, canViewModerated))) {
        return { kind: "not-found" };
      }
    } else {
      if (!canViewModerated) return { kind: "not-found" };
    }
  } else {
    return { kind: "unauthorized" };
  }

  try {
    const storage = getImageStorage();
    const object = await storage.get(record.objectKey);
    return {
      kind: "found",
      body: object.body,
      contentType: record.mimeType,
      contentLength: object.contentLength,
      originalName: record.originalName,
      status: record.status,
      id: record.id,
    };
  } catch {
    return { kind: "not-found" };
  }
}
