import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_SERVER_URL: z.url(),
    VITE_SENTRY_DSN: z.string().url().optional(),
  },
  // SAFETY: Vite runtime injects the env object onto import.meta.
  runtimeEnv: (
    import.meta as ImportMeta & {
      env: Record<string, string | boolean | undefined>;
    }
  ).env,
  skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
  emptyStringAsUndefined: true,
});
