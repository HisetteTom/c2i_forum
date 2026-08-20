import { auth, type AuthSession } from "@c2i_forum/auth";
import { report } from "@c2i_forum/db/schema/report";
import type { EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";
import { setUser } from "./sentry";

export type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & { role: string };
};

export type AppVariables = EvlogVariables["Variables"] & { forumSession: ForumSession };

const originalGetSession = auth.api.getSession.bind(auth.api);
const requestSessionMap = new WeakMap<object, Promise<AuthSession | null>>();

// SAFETY: Wrapper adheres to Better-Auth getSession signature while memoizing by request headers.
auth.api.getSession = ((options: { headers: Headers }) => {
  if (options?.headers instanceof Headers) {
    let pending = requestSessionMap.get(options.headers);
    if (!pending) {
      // SAFETY: originalGetSession returns a Promise resolving to the session or null.
      pending = originalGetSession(options) as Promise<AuthSession | null>;
      requestSessionMap.set(options.headers, pending);
    }
    return pending;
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
  // SAFETY: The database guarantees user role is populated on authenticated session objects.
  const forumSession = session as ForumSession;
  c.set("forumSession", forumSession);
  setUser({
    id: forumSession.user.id,
    email: forumSession.user.email,
    username: forumSession.user.name,
    role: forumSession.user.role,
  });
  await next();
};

export function isAdminRole(role: string) {
  return role === "ADMIN";
}

export function isStaffRole(role: string) {
  return role === "ADMIN" || role === "TECHNICIAN";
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
