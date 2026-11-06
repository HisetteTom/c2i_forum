// Client env for the web app.
//
// Uses zod/mini (tree-shakeable) instead of `zod` + @t3-oss/env-core: this
// module is imported by the entry bundle, and the classic zod build shipped
// ~340 KB of (uncompressed) source to every page.
import * as z from "zod/mini";

const webEnvSchema = z.object({
  VITE_SERVER_URL: z.url(),
  VITE_TRACEWAY_CONNECTION_STRING: z.optional(z.string().check(z.minLength(1))),
});
export type WebEnv = z.infer<typeof webEnvSchema>;

const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
// `process` only exists in Node (tests, SSR); Vite statically replaces NODE_ENV.
// oxlint-disable-next-line anti-slop/no-runtime-typeof
const nodeEnv = typeof process === "undefined" ? undefined : process.env;

const skipValidation =
  process.env.NODE_ENV === "test" ||
  nodeEnv?.SKIP_ENV_VALIDATION === "true" ||
  nodeEnv?.SKIP_ENV_VALIDATION === "1";

// Empty strings count as unset (same as the previous emptyStringAsUndefined).
const raw = {
  VITE_SERVER_URL: viteEnv?.VITE_SERVER_URL || undefined,
  VITE_TRACEWAY_CONNECTION_STRING: viteEnv?.VITE_TRACEWAY_CONNECTION_STRING || undefined,
};

function readEnv(): WebEnv {
  const parsed = webEnvSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (skipValidation) return { ...raw, VITE_SERVER_URL: raw.VITE_SERVER_URL ?? "" };
  throw new Error(`❌ Invalid environment variables: ${z.prettifyError(parsed.error)}`);
}

export const env: Readonly<WebEnv> = Object.freeze(readEnv());
