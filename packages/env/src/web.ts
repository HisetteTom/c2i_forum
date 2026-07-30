const runtimeEnv = (
  import.meta as ImportMeta & {
    env?: Record<string, string | boolean | undefined>;
  }
).env;

function readServerUrl() {
  const value = runtimeEnv?.VITE_SERVER_URL;
  const skipValidation =
    typeof process !== "undefined" && process.env.SKIP_ENV_VALIDATION === "true";

  if (skipValidation) return String(value ?? "");
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("Invalid environment variable: VITE_SERVER_URL is required");
  }

  try {
    new URL(value);
  } catch {
    throw new Error("Invalid environment variable: VITE_SERVER_URL must be a URL");
  }

  return value;
}

export const env = Object.freeze({
  VITE_SERVER_URL: readServerUrl(),
});
