import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { AppVariables } from "../session";
import { isStaffRole } from "../session";
import {
  categoriesResponseSchema,
  categoryCreateSchema,
  categoryResponseSchema,
  categorySlugPattern,
  categoryUpdateSchema,
  errorResponseSchema,
} from "../schemas";
import {
  archiveCategory,
  createCategory,
  invalidateCategoryCache,
  listCategories,
  updateCategory,
} from "../category-service";

export { invalidateCategoryCache };

export const categoriesRouter = new OpenAPIHono<{ Variables: AppVariables }>();

const staffRequiredError = {
  error: { code: "FORBIDDEN", message: "Staff access required" },
};
const invalidSlugError = {
  error: {
    code: "INVALID_SLUG",
    message: "Category slug must use lowercase letters, numbers, and hyphens",
  },
};

const CATEGORY_PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300";
const CATEGORY_PRIVATE_CACHE_CONTROL = "private, no-store";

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
    200: {
      description: "List of categories",
      content: { "application/json": { schema: categoriesResponseSchema } },
    },
    403: {
      description: "Staff access required for archived categories",
      content: { "application/json": { schema: errorResponseSchema } },
    },
  },
});

const createCategoryRoute = createRoute({
  method: "post",
  path: "/api/forum/categories",
  tags: ["Categories"],
  summary: "Create a forum category (Staff only)",
  responses: {
    201: {
      description: "Category created",
      content: { "application/json": { schema: categoryResponseSchema } },
    },
    400: {
      description: "Invalid category details",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    403: {
      description: "Staff access required",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    409: {
      description: "Duplicate category slug",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    500: {
      description: "Category creation failed",
      content: { "application/json": { schema: errorResponseSchema } },
    },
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
    200: {
      description: "Category updated",
      content: { "application/json": { schema: categoryResponseSchema } },
    },
    400: {
      description: "Invalid slug or fields",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    403: {
      description: "Staff access required",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    404: {
      description: "Category not found",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    500: {
      description: "Category update failed",
      content: { "application/json": { schema: errorResponseSchema } },
    },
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
    200: {
      description: "Category archived",
      content: { "application/json": { schema: categoryResponseSchema } },
    },
    400: {
      description: "Invalid slug",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    403: {
      description: "Staff access required",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    404: {
      description: "Category not found",
      content: { "application/json": { schema: errorResponseSchema } },
    },
    500: {
      description: "Archive failed",
      content: { "application/json": { schema: errorResponseSchema } },
    },
  },
});

categoriesRouter.openapi(getCategoriesRoute, async (c) => {
  const session = c.get("forumSession");
  const includeArchived = c.req.query("includeArchived") === "true";
  const isStaff = isStaffRole(session.user.role);

  if (includeArchived && !isStaff) {
    return c.json(staffRequiredError, 403);
  }

  const records = await listCategories({ includeArchived });

  c.header(
    "Cache-Control",
    includeArchived ? CATEGORY_PRIVATE_CACHE_CONTROL : CATEGORY_PUBLIC_CACHE_CONTROL,
  );
  return c.json({ categories: records }, 200);
});

categoriesRouter.openapi(createCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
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

  const result = await createCategory({
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description,
    icon: parsed.data.icon,
  });

  if (result.kind === "duplicate") {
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

  if (result.kind === "failed") {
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

  return c.json({ category: result.category }, 201);
});

categoriesRouter.openapi(updateCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json(staffRequiredError, 403);
  }
  const slug = c.req.param("slug");
  if (!categorySlugPattern.test(slug)) {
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

  const result = await updateCategory({
    slug,
    name: parsed.data.name,
    description: parsed.data.description,
    icon: parsed.data.icon,
  });

  if (result.kind === "not-found") {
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

  return c.json({ category: result.category }, 200);
});

categoriesRouter.openapi(archiveCategoryRoute, async (c) => {
  const session = c.get("forumSession");
  if (!isStaffRole(session.user.role)) {
    return c.json(staffRequiredError, 403);
  }
  const slug = c.req.param("slug");
  if (!categorySlugPattern.test(slug)) {
    return c.json(invalidSlugError, 400);
  }

  const result = await archiveCategory(slug);
  if (result.kind === "not-found") {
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

  return c.json({ category: result.category }, 200);
});

export default categoriesRouter;
