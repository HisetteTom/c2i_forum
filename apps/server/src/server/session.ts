import { auth, type AuthSession, isAdminRole, isStaffRole } from "@c2i_forum/auth";
import type { EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";
import { setUser } from "./sentry";

export { isAdminRole, isStaffRole };

export type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & { role: string };
};

export type AppVariables = EvlogVariables["Variables"] & { forumSession: ForumSession };

export const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const existingSession = c.get("forumSession");
  if (existingSession) {
    return next();
  }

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
