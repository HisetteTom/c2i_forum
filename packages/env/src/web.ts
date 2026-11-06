// Client env for the web app.
//
// Deliberately dependency-free: this module is imported by the entry bundle,
// and pulling in zod + @t3-oss/env-core here shipped ~340 KB of (uncompressed)
// zod source to every page. Two variables don't need a schema library.
type WebEnv = {
  VITE_SERVER_URL: string;
  VITE_TRACEWAY_CONNECTION_STRING: string | undefined;
};

const raw =
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env ?? {};

const nodeEnv = typeof process === "undefined" ? undefined : process.env;
const skipValidation =
  process.env.NODE_ENV === "test" ||
  nodeEnv?.SKIP_ENV_VALIDATION === "true" ||
  nodeEnv?.SKIP_ENV_VALIDATION === "1";

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function readEnv(): WebEnv {
  const serverUrl = optionalString(raw.VITE_SERVER_URL);
  if (!skipValidation) {
    let valid = false;
    try {
      valid = Boolean(serverUrl && new URL(serverUrl));
    } catch {
      valid = false;
    }
    if (!valid) throw new Error("❌ Invalid environment variables: VITE_SERVER_URL must be a URL");
  }
  return {
    VITE_SERVER_URL: serverUrl as string,
    VITE_TRACEWAY_CONNECTION_STRING: optionalString(raw.VITE_TRACEWAY_CONNECTION_STRING),
  };
}

export const env: Readonly<WebEnv> = Object.freeze(readEnv());
