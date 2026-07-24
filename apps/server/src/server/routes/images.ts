import app from "../app";
import { env } from "@c2i_forum/env/server";
import { z } from "zod";
import {
  authorizeImage,
  cleanupQuarantinedImages,
  completeImage,
  getImageUrl,
} from "../image-service";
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

app.post("/api/images/:id/complete", async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(
      { error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" } },
      400,
    );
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

app.get("/api/images/:id/url", async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(
      { error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" } },
      400,
    );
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

app.get("/api/images/:id/download", async (c) => {
  const id = c.req.param("id");
  if (!z.uuid().safeParse(id).success) {
    return c.json(
      { error: { code: "INVALID_IMAGE_ID", message: "Image identifier is invalid" } },
      400,
    );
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
