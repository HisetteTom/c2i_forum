import app from "../app";
import { db } from "@c2i_forum/db";
import { category } from "@c2i_forum/db/schema/category";
import { asc, eq } from "drizzle-orm";
import { categoryCreateSchema, categorySlugPattern, categoryUpdateSchema } from "../schemas";
import { serializeCategory } from "../serializers";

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
