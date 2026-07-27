import app from "../app";
import { auth } from "@c2i_forum/auth";
import { db } from "@c2i_forum/db";
import { user } from "@c2i_forum/db/schema/auth";
import { asc, count, eq, sql } from "drizzle-orm";
import { roleUpdateSchema } from "../schemas";

const adminUserSelection = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
};

import { createRoute, z } from "@hono/zod-openapi";

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

const getSessionRoute = createRoute({
  method: "get",
  path: "/api/forum/session",
  tags: ["Session"],
  summary: "Get current authenticated user session",
  responses: {
    200: { description: "Session details" },
  },
});

const getAdminUsersRoute = createRoute({
  method: "get",
  path: "/api/admin/users",
  tags: ["Admin"],
  summary: "List all users (Admin only)",
  responses: {
    200: { description: "User list" },
    403: { description: "Admin access required" },
  },
});

const updateAdminUserRoleRoute = createRoute({
  method: "patch",
  path: "/api/admin/users/{id}/role",
  tags: ["Admin"],
  summary: "Update user role (Admin only)",
  request: {
    params: z.object({ id: z.string() }),
  },
  responses: {
    200: { description: "Updated user details" },
    400: { description: "Invalid role or user ID" },
    403: { description: "Admin access required" },
    404: { description: "User not found" },
    409: { description: "Role unchanged or final admin protected" },
    500: { description: "Update failed" },
  },
});

app.openapi(getSessionRoute, (c) => {
  const session = c.get("forumSession");

  return c.json({
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role ?? "STUDENT",
    },
    session: {
      expiresAt: session.session.expiresAt,
    },
  });
});

app.openapi(getAdminUsersRoute, async (c) => {
  if (c.get("forumSession").user.role !== "ADMIN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }

  const users = await db
    .select(adminUserSelection)
    .from(user)
    .orderBy(asc(user.name), asc(user.email), asc(user.id));

  return c.json({ users });
});

app.openapi(updateAdminUserRoleRoute, async (c) => {
  if (c.get("forumSession").user.role !== "ADMIN") {
    return c.json({ error: { code: "FORBIDDEN", message: "Admin access required" } }, 403);
  }

  const userId = c.req.param("id");
  if (!userId.trim()) {
    return c.json(
      { error: { code: "INVALID_USER_ID", message: "User identifier is invalid" } },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = roleUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: { code: "INVALID_ROLE", message: "User role is invalid" } }, 400);
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(22062027)`);
    const [target] = await tx
      .select(adminUserSelection)
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);

    if (!target) return { kind: "not-found" as const };
    if (target.role === parsed.data.role) return { kind: "unchanged" as const };

    if (target.role === "ADMIN" && parsed.data.role !== "ADMIN") {
      const [adminCount] = await tx
        .select({ count: count() })
        .from(user)
        .where(eq(user.role, "ADMIN"));
      if (Number(adminCount?.count ?? 0) <= 1) return { kind: "final-admin" as const };
    }

    const [updated] = await tx
      .update(user)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning(adminUserSelection);
    return updated ? { kind: "updated" as const, user: updated } : { kind: "failed" as const };
  });

  if (result.kind === "not-found") {
    return c.json({ error: { code: "USER_NOT_FOUND", message: "User was not found" } }, 404);
  }
  if (result.kind === "unchanged") {
    return c.json(
      { error: { code: "ROLE_UNCHANGED", message: "User already has that role" } },
      409,
    );
  }
  if (result.kind === "final-admin") {
    return c.json(
      { error: { code: "FINAL_ADMIN_PROTECTED", message: "The final Admin cannot be demoted" } },
      409,
    );
  }
  if (result.kind === "failed") {
    return c.json(
      { error: { code: "ROLE_UPDATE_FAILED", message: "User role could not be updated" } },
      500,
    );
  }

  return c.json({ user: result.user });
});
