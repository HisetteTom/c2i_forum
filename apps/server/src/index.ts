import { auth, type AuthSession } from "@c2i_forum/auth";
import { isJuniaEmail } from "@c2i_forum/auth/policy";
import { db } from "@c2i_forum/db";
import { category } from "@c2i_forum/db/schema/category";
import { user } from "@c2i_forum/db/schema/auth";
import { env } from "@c2i_forum/env/server";
import { asc, count, eq, sql } from "drizzle-orm";
import { initLogger } from "evlog";
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { evlog, type EvlogVariables } from "evlog/hono";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";

initLogger({
  env: { service: "c2i_forum-server" },
});

const identifyUser = createAuthMiddleware(auth as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});
const categorySlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
});
const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined);

type CategoryRecord = typeof category.$inferSelect;

function serializeCategory(record: CategoryRecord) {
  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    description: record.description,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

type ForumSession = Omit<AuthSession, "user"> & {
  user: Omit<AuthSession["user"], "role"> & {
    role: string;
  };
};

type AppVariables = EvlogVariables["Variables"] & {
  forumSession: ForumSession;
};

const app = new Hono<{ Variables: AppVariables }>();

app.use(evlog());
app.use("*", async (c, next) => {
  await identifyUser(c.get("log"), c.req.raw.headers, c.req.path);
  await next();
});

app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);
app.post("/api/bootstrap/admin", async (c) => {
  const expectedToken = env.ADMIN_BOOTSTRAP_TOKEN ?? env.BETTER_AUTH_SECRET;
  if (c.req.header("x-bootstrap-token") !== expectedToken) {
    return c.json(
      {
        error: {
          code: "BOOTSTRAP_TOKEN_INVALID",
          message: "Bootstrap authorization failed",
        },
      },
      401,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const parsed = z.object({ email: z.string().email() }).safeParse(body);
  if (!parsed.success || !isJuniaEmail(parsed.data.email)) {
    return c.json(
      {
        error: {
          code: "INVALID_BOOTSTRAP_REQUEST",
          message: "A Junia user email is required",
        },
      },
      400,
    );
  }

  const admin = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(22062026)`);

    const adminResult = await tx
      .select({ adminCount: count() })
      .from(user)
      .where(eq(user.role, "ADMIN"));
    if (Number(adminResult[0]?.adminCount ?? 0) > 0) {
      return null;
    }

    const target = await tx.query.user.findFirst({
      where: eq(user.email, parsed.data.email.toLowerCase()),
    });
    if (!target) {
      return undefined;
    }

    const [promoted] = await tx
      .update(user)
      .set({ role: "ADMIN", updatedAt: new Date() })
      .where(eq(user.id, target.id))
      .returning({ id: user.id, email: user.email, role: user.role });

    return promoted;
  });

  if (admin === null) {
    return c.json(
      {
        error: {
          code: "ADMIN_ALREADY_BOOTSTRAPPED",
          message: "The first Admin is already established",
        },
      },
      409,
    );
  }
  if (!admin) {
    return c.json(
      {
        error: {
          code: "USER_NOT_FOUND",
          message: "The requested User does not exist",
        },
      },
      404,
    );
  }

  return c.json({ admin }, 200);
});
app.use("/api/forum/*", async (c, next) => {
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
        },
      },
      401,
    );
  }

  c.set("forumSession", session);
  await next();
});

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.get("/api/forum/session", (c) => {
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
app.get("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const includeArchived = c.req.query("includeArchived") === "true";
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";

  if (includeArchived && !isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }

  const rows = includeArchived
    ? await db.select().from(category).orderBy(asc(category.name), asc(category.slug))
    : await db
        .select()
        .from(category)
        .where(eq(category.isActive, true))
        .orderBy(asc(category.name), asc(category.slug));

  return c.json({ categories: rows.map(serializeCategory) });
});

app.post("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = categoryCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name, slug, and description are invalid",
        },
      },
      400,
    );
  }
  if (!categorySlugPattern.test(parsed.data.slug)) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const duplicate = await db.query.category.findFirst({
    where: eq(category.slug, parsed.data.slug),
  });
  if (duplicate) {
    return c.json(
      {
        error: {
          code: "DUPLICATE_SLUG",
          message: "Category slug is already in use",
        },
      },
      409,
    );
  }

  try {
    const [created] = await db
      .insert(category)
      .values({
        name: parsed.data.name,
        slug: parsed.data.slug,
        description: parsed.data.description ?? null,
      })
      .returning();
    if (!created) {
      return c.json(
        {
          error: {
            code: "CATEGORY_CREATE_FAILED",
            message: "Category could not be created",
          },
        },
        500,
      );
    }

    return c.json({ category: serializeCategory(created) }, 201);
  } catch {
    return c.json(
      {
        error: {
          code: "DUPLICATE_SLUG",
          message: "Category slug is already in use",
        },
      },
      409,
    );
  }
});

app.patch("/api/forum/categories/:slug", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }
  const parsed = categoryUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name or description is invalid",
        },
      },
      400,
    );
  }

  const existing = await db.query.category.findFirst({
    where: eq(category.slug, c.req.param("slug")),
  });
  if (!existing) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }

  const [updated] = await db
    .update(category)
    .set({
      ...(parsed.data.name === undefined ? {} : { name: parsed.data.name }),
      ...(parsed.data.description === undefined
        ? {}
        : { description: parsed.data.description ?? null }),
      updatedAt: new Date(),
    })
    .where(eq(category.slug, existing.slug))
    .returning();
  if (!updated) {
    return c.json(
      {
        error: {
          code: "CATEGORY_UPDATE_FAILED",
          message: "Category could not be updated",
        },
      },
      500,
    );
  }

  return c.json({ category: serializeCategory(updated) });
});

app.post("/api/forum/categories/:slug/archive", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Staff access required",
        },
      },
      403,
    );
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(
      {
        error: {
          code: "INVALID_SLUG",
          message: "Category slug must use lowercase letters, numbers, and hyphens",
        },
      },
      400,
    );
  }

  const existing = await db.query.category.findFirst({
    where: eq(category.slug, c.req.param("slug")),
  });
  if (!existing) {
    return c.json(
      {
        error: {
          code: "CATEGORY_NOT_FOUND",
          message: "Category was not found",
        },
      },
      404,
    );
  }

  const [archived] = await db
    .update(category)
    .set({ isActive: false, updatedAt: new Date() })
    .where(eq(category.slug, existing.slug))
    .returning();
  if (!archived) {
    return c.json(
      {
        error: {
          code: "CATEGORY_ARCHIVE_FAILED",
          message: "Category could not be archived",
        },
      },
      500,
    );
  }

  return c.json({ category: serializeCategory(archived) });
});

app.get("/", (c) => {
  return c.text("OK");
});

export default app;
