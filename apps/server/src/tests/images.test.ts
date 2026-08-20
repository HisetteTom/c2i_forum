import { beforeEach, describe, expect, test } from "vitest";
import sharp from "sharp";
import {
  extractImageReferences,
  getActiveSharpCount,
  getImageStorage,
  getSharpQueueLength,
  imageObjectKey,
  isAllowedImageType,
  MAX_CONCURRENT_SHARP,
  setImageStorageForTests,
  validateAndSanitizeImage,
  withSharpThrottle,
} from "../server/image-service";

beforeEach(() => setImageStorageForTests());

describe("image primitives", () => {
  test("recognizes allowed image types and builds quarantine keys", () => {
    expect(isAllowedImageType("image/png")).toBe(true);
    expect(isAllowedImageType("image/svg+xml")).toBe(false);
    expect(imageObjectKey("image-id")).toBe("quarantine/image-id");
  });

  test("selects the in-memory adapter in the test runtime", () => {
    setImageStorageForTests(undefined);
    expect(getImageStorage()).toBeDefined();
  });

  test("supports the in-memory storage contract", async () => {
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

  test("validates and sanitizes actual image content", async () => {
    const png = await sharp({
      create: {
        width: 2,
        height: 3,
        channels: 4,
        background: { r: 245, g: 169, b: 127, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    await expect(
      validateAndSanitizeImage(
        { body: png, contentType: "image/png", contentLength: png.byteLength },
        "image/png",
      ),
    ).resolves.toMatchObject({ contentType: "image/png", width: 2, height: 3 });
    await expect(
      validateAndSanitizeImage(
        { body: png, contentType: "image/png", contentLength: png.byteLength },
        "image/jpeg",
      ),
    ).rejects.toThrow("does not match");
    await expect(
      validateAndSanitizeImage(
        { body: new Uint8Array([1, 2]), contentType: "image/png", contentLength: 2 },
        "image/png",
      ),
    ).rejects.toThrow();
    await expect(
      validateAndSanitizeImage(
        { body: new Uint8Array(1), contentType: "image/png", contentLength: 10 * 1024 * 1024 + 1 },
        "image/png",
      ),
    ).rejects.toThrow("10 MB");
    await expect(
      validateAndSanitizeImage(
        { body: png, contentType: "image/png", contentLength: png.byteLength },
        "image/svg+xml",
      ),
    ).rejects.toThrow("not allowed");
  });

  test("throttles concurrent sharp executions to max 4", async () => {
    let maxSeenConcurrent = 0;
    const taskCount = 10;
    const taskPromises = Array.from({ length: taskCount }, async () => {
      return withSharpThrottle(async () => {
        const current = getActiveSharpCount();
        if (current > maxSeenConcurrent) {
          maxSeenConcurrent = current;
        }
        expect(current).toBeLessThanOrEqual(MAX_CONCURRENT_SHARP);
        await new Promise((resolve) => setTimeout(resolve, 20));
        return current;
      });
    });

    await Promise.all(taskPromises);
    expect(maxSeenConcurrent).toBe(MAX_CONCURRENT_SHARP);
    expect(getActiveSharpCount()).toBe(0);
    expect(getSharpQueueLength()).toBe(0);
  });
});
