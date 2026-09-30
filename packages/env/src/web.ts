import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_SERVER_URL: z.url(),
    VITE_TRACEWAY_CONNECTION_STRING: z.string().optional(),
  },
  runtimeEnv: (
    import.meta as ImportMeta & {
      env: Record<string, string | boolean | undefined>;
    }
  ).env,
  skipValidation:
    process.env.NODE_ENV === "test" ||
    process.env.SKIP_ENV_VALIDATION === "true" ||
    process.env.SKIP_ENV_VALIDATION === "1",
  emptyStringAsUndefined: true,
});
