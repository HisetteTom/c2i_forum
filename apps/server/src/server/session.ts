import { auth, type AuthSession } from "@c2i_forum/auth";
import { report } from "@c2i_forum/db/schema/report";
import type { EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";

export type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & { role: string };
};

export type AppVariables = EvlogVariables["Variables"] & { forumSession: ForumSession };

const originalGetSession = auth.api.getSession.bind(auth.api);
const requestSessionMap = new WeakMap<object, Promise<AuthSession | null>>();

interface CachedSession {
  session: AuthSession | null;
  expiresAt: number;
}
const sessionCache = new Map<string, CachedSession>();
const SESSION_CACHE_TTL_MS = 2_000;

export function clearSessionCache(tokenOrHeader?: string) {
  if (tokenOrHeader) {
    sessionCache.delete(tokenOrHeader);
  } else {
    sessionCache.clear();
  }
}

auth.api.getSession = (async (options: { headers: Headers }) => {
  if (options?.headers && typeof options.headers === "object") {
    const authHeader = options.headers.get("authorization") || options.headers.get("cookie") || "";
    if (authHeader) {
      const cached = sessionCache.get(authHeader);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.session;
      }
    }
    let pending = requestSessionMap.get(options.headers);
    if (!pending) {
      pending = originalGetSession(options) as Promise<AuthSession | null>;
      requestSessionMap.set(options.headers, pending);
    }
    const result = await pending;
    if (authHeader) {
      sessionCache.set(authHeader, {
        session: result,
        expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
      });
    }
    return result;
  }
  return originalGetSession(options);
}) as typeof auth.api.getSession;

export const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session || !session.user) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } }, 401);
  }
  c.set("forumSession", session as ForumSession);
  await next();
};

export function isAdminRole(role: string) {
  return role === "ADMIN";
}

export function serializeReport(record: {
  report: typeof report.$inferSelect;
  reporter: { name: string; role: string };
  resolver?: { name: string; role: string } | null;
}) {
  return {
    id: record.report.id,
    target: record.report.ticketId
      ? { type: "TICKET" as const, id: record.report.ticketId }
      : { type: "COMMENT" as const, id: record.report.commentId },
    reason: record.report.reason,
    detail: record.report.detail,
    status: record.report.status,
    resolution: record.report.resolution,
    reporter: record.reporter,
    resolver: record.resolver ?? null,
    createdAt: record.report.createdAt,
    updatedAt: record.report.updatedAt,
    resolvedAt: record.report.resolvedAt,
  };
}
