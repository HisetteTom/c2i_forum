import { auth, type AuthSession, isAdminRole, isStaffRole } from "@c2i_forum/auth";
import type { EvlogVariables } from "evlog/hono";
import type { Context, MiddlewareHandler } from "hono";
import { setUser } from "./telemetry";

export { isAdminRole, isStaffRole };

export type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & { role: string };
};

export type AppVariables = EvlogVariables["Variables"] & { forumSession: ForumSession };

const sessionResolved = new WeakSet<Request>();

/**
 * Resolve the Better Auth session at most once per request and cache it on
 * the context. Returns null for anonymous requests.
 */
export async function resolveForumSession(
  c: Context<{ Variables: AppVariables }>,
): Promise<ForumSession | null> {
  const existing = c.get("forumSession");
  if (existing) return existing;
  if (sessionResolved.has(c.req.raw)) return null;
  sessionResolved.add(c.req.raw);

  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session || !session.user) return null;
  const forumSession = session as ForumSession;
  c.set("forumSession", forumSession);
  setUser({
    id: forumSession.user.id,
    email: forumSession.user.email,
    username: forumSession.user.name,
    role: forumSession.user.role,
  });
  return forumSession;
}

export const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const session = await resolveForumSession(c);
  if (!session) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Authentication required" } }, 401);
  }
  await next();
};
