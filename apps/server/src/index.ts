import { auth, type AuthSession } from "@c2i_forum/auth";
import { isJuniaEmail } from "@c2i_forum/auth/policy";
import { db } from "@c2i_forum/db";
import { ticket, ticketStatusValues } from "@c2i_forum/db/schema/ticket";
import { category } from "@c2i_forum/db/schema/category";
import { user } from "@c2i_forum/db/schema/auth";
import { env } from "@c2i_forum/env/server";
import { and, asc, count, desc, eq, ilike, lt, ne, or, sql } from "drizzle-orm";
import { initLogger } from "evlog";
import { createAuthMiddleware, type BetterAuthInstance } from "evlog/better-auth";
import { evlog, type EvlogVariables } from "evlog/hono";
import type { MiddlewareHandler } from "hono";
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

const ticketStatusSchema = z.enum(ticketStatusValues);
const ticketListQuerySchema = z.object({
  status: ticketStatusSchema.optional(),
  category: z.string().trim().min(1).max(80).optional(),
  search: z.string().trim().max(200).optional(),
  cursor: z.string().min(1).optional(),
  mine: z.boolean().default(false),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const ticketCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: z.string().trim().min(1).max(20_000),
  categorySlug: z.string().trim().min(1).max(80),
});
const ticketCursorSchema = z.object({
  updatedAt: z.string().datetime(),
  id: z.string().uuid(),
});

type TicketRecord = typeof ticket.$inferSelect;

function encodeTicketCursor(record: Pick<TicketRecord, "updatedAt" | "id">) {
  return btoa(JSON.stringify({ updatedAt: record.updatedAt.toISOString(), id: record.id }))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function decodeTicketCursor(value: string) {
  try {
    const padded = value
      .replaceAll("-", "+")
      .replaceAll("_", "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const parsed = ticketCursorSchema.safeParse(JSON.parse(atob(padded)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function serializeTicket(record: {
  ticket: TicketRecord;
  author: { name: string; role: string };
  category: { id: string; name: string; slug: string; description: string | null };
}) {
  return {
    id: record.ticket.id,
    title: record.ticket.title,
    body: record.ticket.body,
    status: record.ticket.status,
    createdAt: record.ticket.createdAt,
    updatedAt: record.ticket.updatedAt,
    author: record.author,
    category: record.category,
    images: [],
    contentReferences: [],
    comments: [],
    repliesCount: 0,
  };
}

const ticketSelection = {
  ticket: {
    id: ticket.id,
    title: ticket.title,
    body: ticket.body,
    authorId: ticket.authorId,
    categoryId: ticket.categoryId,
    status: ticket.status,
    isVisible: ticket.isVisible,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  },
  author: {
    name: user.name,
    role: user.role,
  },
  category: {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
  },
};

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
const requireForumSession: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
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
};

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

app.use("/api/forum/*", requireForumSession);
app.use("/api/tickets", requireForumSession);
app.use("/api/tickets/*", requireForumSession);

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

app.post("/api/tickets", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    body = undefined;
  }

  const parsed = ticketCreateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET",
          message: "Ticket title, body, and Category are invalid",
        },
      },
      400,
    );
  }

  const selectedCategory = await db.query.category.findFirst({
    where: eq(category.slug, parsed.data.categorySlug),
  });
  if (!selectedCategory) {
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
  if (!selectedCategory.isActive) {
    return c.json(
      {
        error: {
          code: "CATEGORY_INACTIVE",
          message: "Category is archived",
        },
      },
      409,
    );
  }

  const session = c.get("forumSession");
  try {
    const result = await db.transaction(async (tx) => {
      const [activeCategory] = await tx
        .update(category)
        .set({ isActive: true })
        .where(and(eq(category.id, selectedCategory.id), eq(category.isActive, true)))
        .returning({ id: category.id });
      if (!activeCategory) return { kind: "inactive" as const };

      const [created] = await tx
        .insert(ticket)
        .values({
          title: parsed.data.title,
          body: parsed.data.body,
          authorId: session.user.id,
          categoryId: activeCategory.id,
        })
        .returning();
      return { kind: "created" as const, created };
    });
    if (result.kind === "inactive") {
      return c.json(
        {
          error: {
            code: "CATEGORY_INACTIVE",
            message: "Category is archived",
          },
        },
        409,
      );
    }
    const created = result.created;
    if (!created) {
      return c.json(
        {
          error: {
            code: "TICKET_CREATE_FAILED",
            message: "Ticket could not be created",
          },
        },
        500,
      );
    }

    return c.json(
      {
        ticket: serializeTicket({
          ticket: created,
          author: {
            name: session.user.name,
            role: session.user.role,
          },
          category: {
            id: selectedCategory.id,
            name: selectedCategory.name,
            slug: selectedCategory.slug,
            description: selectedCategory.description,
          },
        }),
      },
      201,
    );
  } catch {
    return c.json(
      {
        error: {
          code: "TICKET_CREATE_FAILED",
          message: "Ticket could not be created",
        },
      },
      500,
    );
  }
});
app.get("/api/tickets", async (c) => {
  const parsed = ticketListQuerySchema.safeParse({
    status: c.req.query("status") || undefined,
    category: c.req.query("category") || undefined,
    search: c.req.query("search") || undefined,
    mine: c.req.query("mine") === "true",
    cursor: c.req.query("cursor") || undefined,
    limit: c.req.query("limit") || undefined,
  });
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET_QUERY",
          message: "Ticket filters are invalid",
        },
      },
      400,
    );
  }

  const cursor = parsed.data.cursor ? decodeTicketCursor(parsed.data.cursor) : null;
  if (parsed.data.cursor && !cursor) {
    return c.json(
      {
        error: {
          code: "INVALID_CURSOR",
          message: "Ticket cursor is invalid",
        },
      },
      400,
    );
  }

  const conditions = [
    eq(ticket.isVisible, true),
    parsed.data.status ? eq(ticket.status, parsed.data.status) : ne(ticket.status, "CLOSED"),
  ];
  if (parsed.data.mine) {
    conditions.push(eq(ticket.authorId, c.get("forumSession").user.id));
  }
  if (parsed.data.category) {
    conditions.push(eq(category.slug, parsed.data.category));
  }
  if (parsed.data.search) {
    const search = `%${parsed.data.search}%`;
    conditions.push(or(ilike(ticket.title, search), ilike(ticket.body, search))!);
  }
  if (cursor) {
    conditions.push(
      or(
        lt(ticket.updatedAt, new Date(cursor.updatedAt)),
        and(eq(ticket.updatedAt, new Date(cursor.updatedAt)), lt(ticket.id, cursor.id)),
      )!,
    );
  }

  const rows = await db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(and(...conditions))
    .orderBy(desc(ticket.updatedAt), desc(ticket.id))
    .limit(parsed.data.limit + 1);

  const hasNextPage = rows.length > parsed.data.limit;
  if (hasNextPage) rows.pop();
  const last = rows.at(-1);

  return c.json({
    tickets: rows.map(serializeTicket),
    nextCursor: hasNextPage && last ? encodeTicketCursor(last.ticket) : null,
  });
});

app.get("/api/tickets/:id", async (c) => {
  const id = c.req.param("id");
  if (!z.string().uuid().safeParse(id).success) {
    return c.json(
      {
        error: {
          code: "INVALID_TICKET_ID",
          message: "Ticket identifier is invalid",
        },
      },
      400,
    );
  }

  const [row] = await db
    .select(ticketSelection)
    .from(ticket)
    .innerJoin(user, eq(ticket.authorId, user.id))
    .innerJoin(category, eq(ticket.categoryId, category.id))
    .where(and(eq(ticket.id, id), eq(ticket.isVisible, true)))
    .limit(1);

  if (!row) {
    return c.json(
      {
        error: {
          code: "TICKET_NOT_FOUND",
          message: "Ticket was not found",
        },
      },
      404,
    );
  }

  return c.json({ ticket: serializeTicket(row) });
});
app.get("/", (c) => {
  return c.text("OK");
});

export default app;
