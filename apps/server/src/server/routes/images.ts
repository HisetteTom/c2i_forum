import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { env } from "@c2i_forum/env/server";
import {
  authorizeImage,
  cleanupQuarantinedImages,
  completeImage,
  getImageBinaryContent,
  getImageUrl,
  uploadQuarantinedImageBinary,
} from "../image-service";
import { imageAuthorizeSchema } from "../schemas";
import { jsonError } from "../http";

export const imagesRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const invalidImageIdError = {
  error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" },
};

const authorizeImageRoute = createRoute({
  method: "post",
  path: "/api/images/authorize",
  tags: ["Images"],
  summary: "Authorize image upload",
  responses: {
    201: { description: "Upload authorized" },
    400: { description: "Invalid image metadata" },
    503: { description: "Image storage unavailable" },
  },
});

const completeImageRoute = createRoute({
  method: "post",
  path: "/api/images/{id}/complete",
  tags: ["Images"],
  summary: "Complete image upload",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Image upload completed" },
    400: { description: "Invalid image ID or content" },
    404: { description: "Image not found" },
  },
});

const getImageUrlRoute = createRoute({
  method: "get",
  path: "/api/images/{id}/url",
  tags: ["Images"],
  summary: "Get presigned URL for image",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Presigned URL returned" },
    400: { description: "Invalid image ID" },
    404: { description: "Image not found" },
  },
});

const downloadImageRoute = createRoute({
  method: "get",
  path: "/api/images/{id}/download",
  tags: ["Images"],
  summary: "Redirect to presigned image download",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    302: { description: "Redirecting to download URL" },
    400: { description: "Invalid image ID" },
    404: { description: "Image not found" },
  },
});

const cleanupImagesRoute = createRoute({
  method: "post",
  path: "/api/internal/images/cleanup",
  tags: ["Images"],
  summary: "Clean up quarantined images (Internal)",
  responses: {
    200: { description: "Cleaned up images count" },
    401: { description: "Invalid authorization token" },
  },
});

const uploadImageRoute = createRoute({
  method: "put",
  path: "/api/images/{id}/upload",
  tags: ["Images"],
  summary: "Upload image binary data",
  request: {
    params: z.object({ id: z.string() }),
    query: z.object({ token: z.string().optional() }),
  },
  responses: {
    200: { description: "Image upload completed" },
    400: { description: "Invalid image upload" },
    401: { description: "Unauthorized" },
    403: { description: "Forbidden" },
    404: { description: "Image not found" },
    413: { description: "Payload too large" },
  },
});

const getImageContentRoute = createRoute({
  method: "get",
  path: "/api/images/{id}/content",
  tags: ["Images"],
  summary: "Get image binary content",
  request: {
    params: z.object({ id: z.string() }),
    query: z.object({
      token: z.string().optional(),
      download: z.string().optional(),
      filename: z.string().optional(),
    }),
  },
  responses: {
    200: { description: "Image binary content" },
    304: { description: "Not modified" },
    400: { description: "Invalid image ID" },
    401: { description: "Unauthorized" },
    404: { description: "Image not found" },
  },
});

imagesRouter.openapi(authorizeImageRoute, async (c) => {
  const parsed = imageAuthorizeSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return jsonError(c, 400, "INVALID_IMAGE", "Image metadata is invalid");
  }

  const result = await authorizeImage({
    uploaderId: c.get("forumSession").user.id,
    fileName: parsed.data.fileName,
    contentType: parsed.data.contentType,
    size: parsed.data.size,
  });
  if (result.kind === "storage-unavailable") {
    return jsonError(c, 503, "IMAGE_STORAGE_UNAVAILABLE", "Image upload is unavailable");
  }
  return c.json(result.authorization, 201);
});

imagesRouter.openapi(completeImageRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(invalidImageIdError, 400);
  }
  const result = await completeImage({
    id,
    uploaderId: c.get("forumSession").user.id,
  });
  if (result.kind === "not-found") {
    return jsonError(c, 404, "IMAGE_NOT_FOUND", "Image upload was not found");
  }
  if (result.kind === "invalid-content") {
    return jsonError(c, 400, "INVALID_IMAGE_CONTENT", "Image content could not be accepted");
  }
  return c.json({ image: result.image });
});

imagesRouter.openapi(getImageUrlRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(invalidImageIdError, 400);
  }
  const viewer = c.get("forumSession").user;
  const result = await getImageUrl({
    id,
    viewerId: viewer.id,
    viewerRole: viewer.role,
  });
  if (result.kind === "not-found") {
    return jsonError(c, 404, "IMAGE_NOT_FOUND", "Image was not found");
  }
  return c.json({ url: result.url, expiresIn: result.expiresIn });
});

imagesRouter.openapi(downloadImageRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(invalidImageIdError, 400);
  }
  const viewer = c.get("forumSession").user;
  const result = await getImageUrl({
    id,
    viewerId: viewer.id,
    viewerRole: viewer.role,
    download: true,
  });
  if (result.kind === "not-found") {
    return jsonError(c, 404, "IMAGE_NOT_FOUND", "Image was not found");
  }
  return c.redirect(result.url, 302);
});

imagesRouter.openapi(cleanupImagesRoute, async (c) => {
  const expectedToken = env.BETTER_AUTH_SECRET;
  if (c.req.header("x-cleanup-token") !== expectedToken) {
    return jsonError(c, 401, "CLEANUP_TOKEN_INVALID", "Cleanup authorization failed");
  }
  return c.json({ deleted: await cleanupQuarantinedImages() });
});

imagesRouter.openapi(uploadImageRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(invalidImageIdError, 400);
  }

  const token = c.req.query("token");
  const session = c.get("forumSession");
  const uploaderId = session?.user?.id;

  const contentType = c.req.header("content-type") || "application/octet-stream";
  const bodyBuffer = await c.req.raw.arrayBuffer();
  const body = new Uint8Array(bodyBuffer);

  const result = await uploadQuarantinedImageBinary({
    id,
    body,
    contentType,
    uploaderId,
    token,
  });

  if (result.kind === "not-found") {
    return jsonError(c, 404, "IMAGE_NOT_FOUND", "Image was not found or expired");
  }
  if (result.kind === "unauthorized") {
    return jsonError(c, 401, "UNAUTHORIZED", "Image upload token is invalid or expired");
  }
  if (result.kind === "forbidden") {
    return jsonError(c, 403, "FORBIDDEN", "You are not authorized to upload to this image");
  }
  if (result.kind === "too-large") {
    return jsonError(c, 413, "IMAGE_TOO_LARGE", "Image exceeds maximum allowed size");
  }
  if (result.kind === "size-mismatch") {
    return jsonError(c, 400, "SIZE_MISMATCH", "Uploaded image size does not match authorization");
  }
  if (result.kind === "invalid-type") {
    return jsonError(c, 400, "INVALID_IMAGE_TYPE", "Image content type is not allowed");
  }

  return c.json({ success: true }, 200);
});

imagesRouter.openapi(getImageContentRoute, async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(invalidImageIdError, 400);
  }

  const token = c.req.query("token");
  const session = c.get("forumSession");
  const viewerId = session?.user?.id;
  const viewerRole = session?.user?.role;

  const result = await getImageBinaryContent({
    id,
    viewerId,
    viewerRole,
    token,
  });

  if (result.kind === "not-found") {
    return jsonError(c, 404, "IMAGE_NOT_FOUND", "Image was not found");
  }
  if (result.kind === "unauthorized") {
    return jsonError(c, 401, "UNAUTHORIZED", "Image access token is invalid or expired");
  }

  const etag = `"${result.id}"`;
  if (c.req.header("if-none-match") === etag) {
    return c.body(null, 304);
  }

  const download = c.req.query("download");
  const filename = c.req.query("filename") || result.originalName;
  const safeFilename = filename.replace(/[\\/\r\n"]/g, "").trim() || "image";
  const disposition = download ? `attachment; filename="${safeFilename}"` : "inline";

  return new Response(result.body, {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Length": String(result.contentLength),
      ETag: etag,
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control":
        result.status === "ATTACHED" ? "public, max-age=31536000, immutable" : "private, no-cache",
    },
  });
});

export default imagesRouter;
