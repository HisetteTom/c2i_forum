import app from "../app";
import { db } from "@c2i_forum/db";
import { comment } from "@c2i_forum/db/schema/comment";
import { image } from "@c2i_forum/db/schema/image";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { env } from "@c2i_forum/env/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  getImageStorage,
  IMAGE_URL_TTL_SECONDS,
  MAX_IMAGE_BYTES,
  QUARANTINE_TTL_MS,
  imageObjectKey,
  validateAndSanitizeImage,
} from "../../images";
import { cleanupQuarantinedImages } from "../image-service";
import { imageAuthorizeSchema } from "../schemas";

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
  } catch (error) {
    console.error("[IMAGE_AUTHORIZE_ERROR]", error);
    await db
      .delete(image)
      .where(eq(image.id, id))
      .catch(() => undefined);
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
