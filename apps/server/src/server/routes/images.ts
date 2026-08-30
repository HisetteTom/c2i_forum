import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { env } from "@c2i_forum/env/server";
import {
  authorizeImage,
  cleanupQuarantinedImages,
  completeImage,
  getImageUrl,
} from "../image-service";
import { imageAuthorizeSchema } from "../schemas";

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

imagesRouter.openapi(authorizeImageRoute, async (c) => {
  const parsed = imageAuthorizeSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_IMAGE", message: "Image metadata is invalid" } }, 400);
  }

  const result = await authorizeImage({
    uploaderId: c.get("forumSession").user.id,
    fileName: parsed.data.fileName,
    contentType: parsed.data.contentType,
    size: parsed.data.size,
  });
  if (result.kind === "storage-unavailable") {
    return c.json(
      { error: { code: "IMAGE_STORAGE_UNAVAILABLE", message: "Image upload is unavailable" } },
      503,
    );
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
    return c.json(
      { error: { code: "IMAGE_NOT_FOUND", message: "Image upload was not found" } },
      404,
    );
  }
  if (result.kind === "invalid-content") {
    return c.json(
      { error: { code: "INVALID_IMAGE_CONTENT", message: "Image content could not be accepted" } },
      400,
    );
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
    return c.json({ error: { code: "IMAGE_NOT_FOUND", message: "Image was not found" } }, 404);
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
    return c.json({ error: { code: "IMAGE_NOT_FOUND", message: "Image was not found" } }, 404);
  }
  return c.redirect(result.url, 302);
});

imagesRouter.openapi(cleanupImagesRoute, async (c) => {
  const expectedToken = env.BETTER_AUTH_SECRET;
  if (c.req.header("x-cleanup-token") !== expectedToken) {
    return c.json(
      { error: { code: "CLEANUP_TOKEN_INVALID", message: "Cleanup authorization failed" } },
      401,
    );
  }
  return c.json({ deleted: await cleanupQuarantinedImages() });
});

export default imagesRouter;
