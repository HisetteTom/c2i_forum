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
import sharp from "sharp";
import { env } from "@c2i_forum/env/server";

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
  ): Promise<string>;
  createDownloadUrl(key: string, downloadName?: string): Promise<string>;
  get(key: string): Promise<StoredObject>;
  put(key: string, object: StoredObject): Promise<void>;
  head(key: string): Promise<{ contentLength: number; contentType?: string }>;
  delete(key: string): Promise<void>;
}

/* c8 ignore next -- exercised by the ignored RustFS adapter. */
function formatPresignedUrlForClient(url: string): string {
  if (url.includes("http://rustfs:9000")) {
    return url.replace("http://rustfs:9000", "http://localhost:9000");
  }
  return url;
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
      .then(() => undefined)
      .catch(async (cause: unknown) => {
        if (!(cause instanceof S3ServiceException) || cause.$metadata.httpStatusCode !== 404) {
          throw cause;
        }
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      })
      .then(async () => {
        await this.client.send(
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
        );
      });
    await this.bucketReady;
  }

  async createUploadUrl(key: string, contentType: AllowedImageType, contentLength: number) {
    await this.ensureBucket();
    const signedUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: contentLength,
      }),
      { expiresIn: 15 * 60 },
    );
    return formatPresignedUrlForClient(signedUrl);
  }

  async createDownloadUrl(key: string, downloadName?: string) {
    const safeDownloadName = downloadName
      ?.replace(/[\\/\r\n]/g, "-")
      .replaceAll('"', "'")
      .trim();
    const commandParams: ConstructorParameters<typeof GetObjectCommand>[0] = {
      Bucket: this.bucket,
      Key: key,
    };
    if (safeDownloadName) {
      commandParams.ResponseContentDisposition = `attachment; filename="${safeDownloadName}"`;
    }
    const signedUrl = await getSignedUrl(this.client, new GetObjectCommand(commandParams), {
      expiresIn: IMAGE_URL_TTL_SECONDS,
    });
    return formatPresignedUrlForClient(signedUrl);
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

  async createUploadUrl(key: string, _contentType: AllowedImageType, _contentLength: number) {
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

export function imageObjectKey(id: string) {
  return `quarantine/${id}`;
}

export function isAllowedImageType(value: string): value is AllowedImageType {
  // SAFETY: allowedImageTypes contains string literal elements corresponding to AllowedImageType union.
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

export async function validateAndSanitizeImage(
  object: StoredObject,
  declaredType: string,
): Promise<{ body: Uint8Array; contentType: AllowedImageType; width: number; height: number }> {
  if (!isAllowedImageType(declaredType)) throw new Error("Image type is not allowed");
  if (object.contentLength > MAX_IMAGE_BYTES || object.body.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds the 10 MB limit");
  }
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
}
