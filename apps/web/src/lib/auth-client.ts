import { env } from "@c2i_forum/env/web";
import { queryOptions } from "@tanstack/react-query";
import { createAuthClient } from "better-auth/react";
import { queryClient } from "./query-client";

function getServerUrl(url: string) {
  const normalized = url.endsWith("/") ? url.slice(0, -1) : url;

  if (!normalized.startsWith("/")) {
    return normalized;
  }

  if ("window" in globalThis) {
    return `${window.location.origin}${normalized}`;
  }

  // SAFETY: Node/Vercel environments define process.env on globalThis.
  const processEnv = (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env;
  const vercelUrl =
    processEnv?.VERCEL_ENV === "production"
      ? (processEnv?.VERCEL_PROJECT_PRODUCTION_URL ?? processEnv?.VERCEL_URL)
      : (processEnv?.VERCEL_URL ?? processEnv?.VERCEL_PROJECT_PRODUCTION_URL);
  if (vercelUrl) {
    const origin = vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`;
    return `${origin}${normalized}`;
  }

  return `http://localhost:3000${normalized}`;
}
export const authClient = createAuthClient({
  // better-auth derives its route-matching base from this URL's path, so the
  // public auth path must equal the server-side mount (/api/auth everywhere)
  baseURL: new URL("/api/auth", getServerUrl(env.VITE_SERVER_URL)).toString(),
});

export const sessionQueryOptions = queryOptions({
  queryKey: ["auth-session"],
  queryFn: () => authClient.getSession(),
  staleTime: 30_000,
});

export type AuthSessionData = Awaited<ReturnType<typeof authClient.getSession>>["data"];

export function clearSessionQuery() {
  queryClient.removeQueries({ queryKey: sessionQueryOptions.queryKey, exact: true });
}
