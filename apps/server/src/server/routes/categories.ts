import app from "../app";
import { db } from "@c2i_forum/db";
import { category } from "@c2i_forum/db/schema/category";
import { asc, eq } from "drizzle-orm";
import { categoryCreateSchema, categorySlugPattern, categoryUpdateSchema } from "../schemas";
import { serializeCategory } from "../serializers";

const staffRequiredError = {
  error: { code: "FORBIDDEN", message: "Staff access required" },
};
const invalidSlugError = {
  error: {
    code: "INVALID_SLUG",
    message: "Category slug must use lowercase letters, numbers, and hyphens",
  },
};

interface CategoryCacheEntry {
  categories: ReturnType<typeof serializeCategory>[];
  expiresAt: number;
}
let categoriesPublicCache: CategoryCacheEntry | null = null;
let categoriesAllCache: CategoryCacheEntry | null = null;
const CATEGORY_CACHE_TTL_MS = 5 * 60 * 1000;

export function invalidateCategoryCache() {
  categoriesPublicCache = null;
  categoriesAllCache = null;
}

app.get("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const includeArchived = c.req.query("includeArchived") === "true";
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";

  if (includeArchived && !isStaff) {
    return c.json(staffRequiredError, 403);
  }

  const now = Date.now();
  const isTest = process.env.NODE_ENV === "test";
  if (!isTest && includeArchived && categoriesAllCache && categoriesAllCache.expiresAt > now) {
    c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    return c.json({ categories: categoriesAllCache.categories });
  }
  if (
    !isTest &&
    !includeArchived &&
    categoriesPublicCache &&
    categoriesPublicCache.expiresAt > now
  ) {
    c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    return c.json({ categories: categoriesPublicCache.categories });
  }

  const rows = includeArchived
    ? await db.select().from(category).orderBy(asc(category.name), asc(category.slug))
    : await db
        .select()
        .from(category)
        .where(eq(category.isActive, true))
        .orderBy(asc(category.name), asc(category.slug));

  const serialized = rows.map(serializeCategory);
  if (includeArchived) {
    categoriesAllCache = { categories: serialized, expiresAt: now + CATEGORY_CACHE_TTL_MS };
  } else {
    categoriesPublicCache = { categories: serialized, expiresAt: now + CATEGORY_CACHE_TTL_MS };
  }

  c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
  return c.json({ categories: serialized });
});

app.post("/api/forum/categories", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(staffRequiredError, 403);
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
    return c.json(invalidSlugError, 400);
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

    invalidateCategoryCache();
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
    return c.json(staffRequiredError, 403);
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(invalidSlugError, 400);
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

  invalidateCategoryCache();
  return c.json({ category: serializeCategory(updated) });
});

app.post("/api/forum/categories/:slug/archive", async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(staffRequiredError, 403);
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(invalidSlugError, 400);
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

  invalidateCategoryCache();
  return c.json({ category: serializeCategory(archived) });
});
