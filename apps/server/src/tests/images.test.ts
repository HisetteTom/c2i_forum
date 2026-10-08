import { beforeEach, describe, expect, test } from "vitest";
import sharp from "sharp";
import { resetDatabase } from "./test-utils";
import { createUser } from "./ticket-fixtures";
import {
  authorizeImage,
  cleanupQuarantinedImages,
  completeImage,
  createImageToken,
  extractImageReferences,
  getImageStorage,
  getImageUrl,
  isAllowedImageType,
  isInternalEndpoint,
  setImageStorageForTests,
  uploadQuarantinedImageBinary,
  verifyImageToken,
} from "../server/image-service";

beforeEach(async () => {
  setImageStorageForTests();
  await resetDatabase();
});

describe("image module domain operations", () => {
  test("recognizes allowed image types and supports in-memory storage contract", async () => {
    expect(isAllowedImageType("image/png")).toBe(true);
    expect(isAllowedImageType("image/jpeg")).toBe(true);
    expect(isAllowedImageType("image/webp")).toBe(true);
    expect(isAllowedImageType("image/gif")).toBe(true);
    expect(isAllowedImageType("image/svg+xml")).toBe(false);

    const storage = getImageStorage();
    const object = {
      body: new Uint8Array([1, 2, 3]),
      contentType: "image/png",
      contentLength: 3,
    };
    const uploadUrl = await storage.createUploadUrl("key", "image/png", 3);
    const downloadUrl = await storage.createDownloadUrl("key", "report.png");
    expect(uploadUrl).toBe("memory://image/key");
    expect(downloadUrl).toContain("expires-in=3600");
    expect(downloadUrl).toContain("download=report.png");
    await expect(storage.createDownloadUrl("\ud800")).resolves.toBe("memory://image/invalid");
    await expect(storage.get("missing")).rejects.toThrow("not found");
    await storage.put("key", object);
    await expect(storage.head("key")).resolves.toEqual({
      contentLength: 3,
      contentType: "image/png",
    });
    await expect(storage.get("key")).resolves.toEqual(object);
    await storage.delete("key");
    await expect(storage.get("key")).rejects.toThrow("not found");
  });

  test("generates and cryptographically verifies image access tokens", () => {
    const id = "c4b7ef15-cc12-40ec-a21a-6d5ca632170a";
    const uploaderId = "user-123";
    const expiresAt = Date.now() + 60_000;

    const uploadToken = createImageToken({
      action: "upload",
      imageId: id,
      userId: uploaderId,
      expiresAt,
    });
    expect(
      verifyImageToken({
        token: uploadToken,
        expectedAction: "upload",
        imageId: id,
        userId: uploaderId,
      }),
    ).toBe(true);
    expect(
      verifyImageToken({
        token: uploadToken,
        expectedAction: "read",
        imageId: id,
        userId: uploaderId,
      }),
    ).toBe(false);
    expect(
      verifyImageToken({
        token: uploadToken,
        expectedAction: "upload",
        imageId: id,
        userId: "wrong-user",
      }),
    ).toBe(false);
    expect(
      verifyImageToken({
        token: uploadToken,
        expectedAction: "upload",
        imageId: "different-id",
        userId: uploaderId,
      }),
    ).toBe(false);

    // Expired token
    const expiredToken = createImageToken({
      action: "upload",
      imageId: id,
      userId: uploaderId,
      expiresAt: Date.now() - 1000,
    });
    expect(
      verifyImageToken({
        token: expiredToken,
        expectedAction: "upload",
        imageId: id,
        userId: uploaderId,
      }),
    ).toBe(false);

    // Tampered token
    const tampered = uploadToken.slice(0, -4) + "abcd";
    expect(
      verifyImageToken({
        token: tampered,
        expectedAction: "upload",
        imageId: id,
        userId: uploaderId,
      }),
    ).toBe(false);

    // Read token
    const readToken = createImageToken({ action: "read", imageId: id, expiresAt });
    expect(verifyImageToken({ token: readToken, expectedAction: "read", imageId: id })).toBe(true);

    // Internal endpoint check
    expect(isInternalEndpoint("http://rustfs:9000")).toBe(true);
    expect(isInternalEndpoint("http://localhost:9002")).toBe(true);
    expect(isInternalEndpoint("https://s3.eu-west-1.amazonaws.com")).toBe(false);
  });

  test("extracts owned attachment references and rejects unsafe references", () => {
    const id = "c4b7ef15-cc12-40ec-a21a-6d5ca632170a";
    expect(
      extractImageReferences(`![one](attachment://${id}) ![two](<attachment://${id}>)`),
    ).toEqual({
      error: null,
      ids: [id],
    });
    expect(extractImageReferences("![remote](https://example.com/a.png)").error).toContain(
      "External",
    );
    expect(extractImageReferences("![bad](attachment://not-an-id)").error).toContain("invalid");
    expect(extractImageReferences("![broken](<>)").error).toContain("External");
    expect(extractImageReferences("plain text")).toEqual({ error: null, ids: [] });
  });

  test("authorizes upload and completes image sanitization lifecycle", async () => {
    const userId = await createUser("image-lifecycle@junia.com");
    if (!userId) throw new Error("User creation failed");

    const png = await sharp({
      create: {
        width: 10,
        height: 20,
        channels: 4,
        background: { r: 245, g: 169, b: 127, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const authRes = await authorizeImage({
      uploaderId: userId,
      fileName: "screenshot.png",
      contentType: "image/png",
      size: png.byteLength,
    });
    expect(authRes.kind).toBe("authorized");
    if (authRes.kind !== "authorized") return;

    const { image: authImage, upload } = authRes.authorization;
    expect(authImage.id).toBeDefined();
    expect(authImage.status).toBe("QUARANTINED");
    expect(upload.url).toContain(authImage.id);

    const storage = getImageStorage();
    await storage.put(authImage.objectKey, {
      body: png,
      contentType: "image/png",
      contentLength: png.byteLength,
    });

    const completeRes = await completeImage({
      id: authImage.id,
      uploaderId: userId,
    });
    expect(completeRes.kind).toBe("completed");
    if (completeRes.kind !== "completed" || !completeRes.image) return;
    expect(completeRes.image.width).toBe(10);
    expect(completeRes.image.height).toBe(20);
    expect(completeRes.image.size).toBeGreaterThan(0);
  });

  test("handles image completion failures on invalid content or wrong uploader", async () => {
    const user1 = await createUser("img-fail-1@junia.com");
    const user2 = await createUser("img-fail-2@junia.com");
    if (!user1 || !user2) throw new Error("Users not created");

    const authRes = await authorizeImage({
      uploaderId: user1,
      fileName: "corrupt.png",
      contentType: "image/png",
      size: 100,
    });
    if (authRes.kind !== "authorized") throw new Error("Auth failed");
    const { image: authImage } = authRes.authorization;

    const wrongUserRes = await completeImage({
      id: authImage.id,
      uploaderId: user2,
    });
    expect(wrongUserRes.kind).toBe("not-found");

    const storage = getImageStorage();
    await storage.put(authImage.objectKey, {
      body: new Uint8Array([0, 1, 2, 3]),
      contentType: "image/png",
      contentLength: 100,
    });

    const invalidContentRes = await completeImage({
      id: authImage.id,
      uploaderId: user1,
    });
    expect(invalidContentRes.kind).toBe("invalid-content");
  });

  test("handles concurrent completeImage requests through internal Sharp pool", async () => {
    const userId = await createUser("sharp-pool@junia.com");
    if (!userId) throw new Error("User creation failed");

    const png = await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 4,
        background: { r: 138, g: 173, b: 244, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const count = 8;
    const authList = await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const res = await authorizeImage({
          uploaderId: userId,
          fileName: `image-${i}.png`,
          contentType: "image/png",
          size: png.byteLength,
        });
        if (res.kind !== "authorized") throw new Error("Auth failed");
        await getImageStorage().put(res.authorization.image.objectKey, {
          body: png,
          contentType: "image/png",
          contentLength: png.byteLength,
        });
        return res.authorization.image.id;
      }),
    );

    const results = await Promise.all(
      authList.map((id) => completeImage({ id, uploaderId: userId })),
    );

    expect(results.every((r) => r.kind === "completed")).toBe(true);
  });

  test("resolves image url and handles missing or invalid ids", async () => {
    const invalidRes = await getImageUrl({
      id: "not-a-uuid",
      viewerId: "viewer-id",
      viewerRole: "STUDENT",
    });
    expect(invalidRes.kind).toBe("not-found");

    const missingRes = await getImageUrl({
      id: "c4b7ef15-cc12-40ec-a21a-6d5ca632170a",
      viewerId: "viewer-id",
      viewerRole: "STUDENT",
    });
    expect(missingRes.kind).toBe("not-found");
  });

  test("cleans up expired quarantined images", async () => {
    const userId = await createUser("cleanup-test@junia.com");
    if (!userId) throw new Error("User creation failed");

    const authRes = await authorizeImage({
      uploaderId: userId,
      fileName: "old.png",
      contentType: "image/png",
      size: 50,
    });
    if (authRes.kind !== "authorized") throw new Error("Auth failed");

    const deletedCount = await cleanupQuarantinedImages(new Date(Date.now() + 48 * 60 * 60 * 1000));
    expect(deletedCount).toBeGreaterThanOrEqual(1);
  });

  test("end-to-end authorized upload and complete with binary data", async () => {
    const userId = await createUser("e2e-image@junia.com");
    if (!userId) throw new Error("User creation failed");

    const png = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const authRes = await authorizeImage({
      uploaderId: userId,
      fileName: "test-bg.png",
      contentType: "image/png",
      size: png.byteLength,
    });
    expect(authRes.kind).toBe("authorized");
    if (authRes.kind !== "authorized") return;

    const token = createImageToken({
      action: "upload",
      imageId: authRes.authorization.image.id,
      userId,
      expiresAt: Date.now() + 60_000,
    });

    const uploadRes = await uploadQuarantinedImageBinary({
      id: authRes.authorization.image.id,
      body: png,
      contentType: "image/png",
      uploaderId: userId,
      token,
    });
    expect(uploadRes.kind).toBe("ok");

    const completeRes = await completeImage({
      id: authRes.authorization.image.id,
      uploaderId: userId,
    });
    expect(completeRes.kind).toBe("completed");
  });
});
