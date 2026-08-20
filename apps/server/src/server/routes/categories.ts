import app from "../app";
import { db } from "@c2i_forum/db";
import { category } from "@c2i_forum/db/schema/category";
import { asc, eq } from "drizzle-orm";
import { categoryCreateSchema, categorySlugPattern, categoryUpdateSchema } from "../schemas";
import { traceCacheGet, traceCachePut, traceCacheInvalidate } from "../sentry";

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
  categories: (typeof category.$inferSelect)[];
  expiresAt: number;
}
let categoriesPublicCache: CategoryCacheEntry | null = null;
let categoriesAllCache: CategoryCacheEntry | null = null;
const CATEGORY_CACHE_TTL_MS = 5 * 60 * 1000;
const CATEGORY_PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300";
const CATEGORY_PRIVATE_CACHE_CONTROL = "private, no-store";

export function invalidateCategoryCache() {
  traceCacheInvalidate("categories", () => {
    categoriesPublicCache = null;
    categoriesAllCache = null;
  });
}

import { createRoute, z } from "@hono/zod-openapi";

const getCategoriesRoute = createRoute({
  method: "get",
  path: "/api/forum/categories",
  tags: ["Categories"],
  summary: "List forum categories",
  request: {
    query: z.object({
      includeArchived: z.string().optional(),
    }),
  },
  responses: {
    200: { description: "List of categories" },
    403: { description: "Staff access required for archived categories" },
  },
});

const createCategoryRoute = createRoute({
  method: "post",
  path: "/api/forum/categories",
  tags: ["Categories"],
  summary: "Create a forum category (Staff only)",
  responses: {
    201: { description: "Category created" },
    400: { description: "Invalid category details" },
    403: { description: "Staff access required" },
    409: { description: "Duplicate category slug" },
    500: { description: "Category creation failed" },
  },
});

const updateCategoryRoute = createRoute({
  method: "patch",
  path: "/api/forum/categories/{slug}",
  tags: ["Categories"],
  summary: "Update category (Staff only)",
  request: {
    params: z.object({ slug: z.string() }),
  },
  responses: {
    200: { description: "Category updated" },
    400: { description: "Invalid slug or fields" },
    403: { description: "Staff access required" },
    404: { description: "Category not found" },
    500: { description: "Category update failed" },
  },
});

const archiveCategoryRoute = createRoute({
  method: "post",
  path: "/api/forum/categories/{slug}/archive",
  tags: ["Categories"],
  summary: "Archive category (Staff only)",
  request: {
    params: z.object({ slug: z.string() }),
  },
  responses: {
    200: { description: "Category archived" },
    400: { description: "Invalid slug" },
    403: { description: "Staff access required" },
    404: { description: "Category not found" },
    500: { description: "Archive failed" },
  },
});

app.openapi(getCategoriesRoute, async (c) => {
  const session = c.get("forumSession");
  const includeArchived = c.req.query("includeArchived") === "true";
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";

  if (includeArchived && !isStaff) {
    return c.json(staffRequiredError, 403);
  }

  const now = Date.now();
  const isTest = process.env.NODE_ENV === "test";

  if (!isTest && includeArchived) {
    const cached = traceCacheGet("categories:all", () =>
      categoriesAllCache && categoriesAllCache.expiresAt > now ? categoriesAllCache : null,
    );
    if (cached) {
      c.header("Cache-Control", CATEGORY_PRIVATE_CACHE_CONTROL);
      return c.json({ categories: cached.categories });
    }
  }

  if (!isTest && !includeArchived) {
    const cached = traceCacheGet("categories:public", () =>
      categoriesPublicCache && categoriesPublicCache.expiresAt > now ? categoriesPublicCache : null,
    );
    if (cached) {
      c.header("Cache-Control", CATEGORY_PUBLIC_CACHE_CONTROL);
      return c.json({ categories: cached.categories });
    }
  }

  const records = await db
    .select()
    .from(category)
    .where(includeArchived ? undefined : eq(category.isActive, true))
    .orderBy(asc(category.name), asc(category.slug));

  if (!isTest) {
    traceCachePut(includeArchived ? "categories:all" : "categories:public", () => {
      if (includeArchived) {
        categoriesAllCache = { categories: records, expiresAt: now + CATEGORY_CACHE_TTL_MS };
      } else {
        categoriesPublicCache = { categories: records, expiresAt: now + CATEGORY_CACHE_TTL_MS };
      }
    });
  }

  c.header(
    "Cache-Control",
    includeArchived ? CATEGORY_PRIVATE_CACHE_CONTROL : CATEGORY_PUBLIC_CACHE_CONTROL,
  );
  return c.json({ categories: records });
});

app.openapi(createCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(staffRequiredError, 403);
  }

  const parsed = categoryCreateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name, slug, description, or icon is invalid",
        },
      },
      400,
    );
  }
  if (!categorySlugPattern.test(parsed.data.slug)) {
    return c.json(invalidSlugError, 400);
  }

  try {
    const [created] = await db
      .insert(category)
      .values({
        name: parsed.data.name,
        slug: parsed.data.slug,
        description: parsed.data.description ?? null,
        icon: parsed.data.icon,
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
    return c.json({ category: created }, 201);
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

app.openapi(updateCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(staffRequiredError, 403);
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(invalidSlugError, 400);
  }

  const parsed = categoryUpdateSchema.safeParse(await c.req.json().catch(() => undefined));
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: "INVALID_CATEGORY",
          message: "Category name, description, or icon is invalid",
        },
      },
      400,
    );
  }

  const updateValues: Partial<typeof category.$inferInsert> = {};
  if (parsed.data.name !== undefined) updateValues.name = parsed.data.name;
  if (parsed.data.description !== undefined) {
    updateValues.description = parsed.data.description ?? null;
  }
  if (parsed.data.icon !== undefined) updateValues.icon = parsed.data.icon;

  const [updated] = await db
    .update(category)
    .set(updateValues)
    .where(eq(category.slug, c.req.param("slug")))
    .returning();
  if (!updated) {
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

  invalidateCategoryCache();
  return c.json({ category: updated });
});

app.openapi(archiveCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  const isStaff = session.user.role === "ADMIN" || session.user.role === "TECHNICIAN";
  if (!isStaff) {
    return c.json(staffRequiredError, 403);
  }
  if (!categorySlugPattern.test(c.req.param("slug"))) {
    return c.json(invalidSlugError, 400);
  }

  const [archived] = await db
    .update(category)
    .set({ isActive: false })
    .where(eq(category.slug, c.req.param("slug")))
    .returning();
  if (!archived) {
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

  invalidateCategoryCache();
  return c.json({ category: archived });
});
