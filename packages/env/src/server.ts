import "dotenv/config";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    CORS_ORIGIN: z.url(),
    RUSTFS_ENDPOINT: z.url().optional(),
    RUSTFS_ACCESS_KEY: z.string().min(1).optional(),
    RUSTFS_SECRET_KEY: z.string().min(1).optional(),
    RUSTFS_BUCKET: z.string().min(1).default("c2i-forum-images"),
    TRACEWAY_URL: z.url().optional(),
    TRACEWAY_BACKEND_TOKEN: z.string().min(1).optional(),
    OTEL_SERVICE_NAME: z.string().min(1).default("c2i-forum-server"),
    METRICS_AUTH_TOKEN: z.string().min(16).optional(),
    DISCORD_WEBHOOK_URL: z.url().optional(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  },
  runtimeEnv: process.env,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
