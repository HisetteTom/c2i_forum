import { auth, type AuthSession } from "@c2i_forum/auth";
import { db } from "@c2i_forum/db";
import { user } from "@c2i_forum/db/schema/auth";
import { report } from "@c2i_forum/db/schema/report";
import { eq } from "drizzle-orm";
import type { EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";

export type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & { role: string };
};

export type AppVariables = EvlogVariables["Variables"] & { forumSession: ForumSession };

export const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } }, 401);
  }
  const [currentUser] = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);
  if (!currentUser) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } }, 401);
  }
  c.set("forumSession", { ...session, user: { ...session.user, ...currentUser } });
  await next();
};

export function isStaffRole(role: string) {
  return role === "ADMIN" || role === "TECHNICIAN";
}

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
