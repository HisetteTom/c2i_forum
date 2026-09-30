import { db } from "@c2i_forum/db";
import { category } from "@c2i_forum/db/schema/category";
import { asc, eq } from "drizzle-orm";
import { traceCacheGet, traceCacheInvalidate, traceCachePut } from "./telemetry";

export type CategoryRecord = typeof category.$inferSelect;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

class TtlCache<T> {
  private entry: CacheEntry<T> | null = null;

  constructor(private readonly ttlMs: number) {}

  get(): T | null {
    if (this.entry && this.entry.expiresAt > Date.now()) {
      return this.entry.data;
    }
    return null;
  }

  set(data: T): void {
    this.entry = {
      data,
      expiresAt: Date.now() + this.ttlMs,
    };
  }

  clear(): void {
    this.entry = null;
  }
}

const CATEGORY_CACHE_TTL_MS = 5 * 60 * 1000;
const publicCategoriesCache = new TtlCache<CategoryRecord[]>(CATEGORY_CACHE_TTL_MS);
const allCategoriesCache = new TtlCache<CategoryRecord[]>(CATEGORY_CACHE_TTL_MS);

export function invalidateCategoryCache(): void {
  traceCacheInvalidate("categories", () => {
    publicCategoriesCache.clear();
    allCategoriesCache.clear();
  });
}

export async function listCategories(options: {
  includeArchived?: boolean;
  isTest?: boolean;
}): Promise<CategoryRecord[]> {
  const { includeArchived = false, isTest = process.env.NODE_ENV === "test" } = options;

  if (!isTest) {
    const cacheKey = includeArchived ? "categories:all" : "categories:public";
    const cache = includeArchived ? allCategoriesCache : publicCategoriesCache;
    const cached = traceCacheGet(cacheKey, () => cache.get());
    if (cached) {
      return cached;
    }
  }

  const records = await db
    .select()
    .from(category)
    .where(includeArchived ? undefined : eq(category.isActive, true))
    .orderBy(asc(category.name), asc(category.slug));

  if (!isTest) {
    const cacheKey = includeArchived ? "categories:all" : "categories:public";
    const cache = includeArchived ? allCategoriesCache : publicCategoriesCache;
    traceCachePut(cacheKey, () => {
      cache.set(records);
    });
  }

  return records;
}

export type CreateCategoryInput = {
  name: string;
  slug: string;
  description?: string | null;
  icon: string;
};

export type CreateCategoryResult =
  | { kind: "created"; category: CategoryRecord }
  | { kind: "duplicate" }
  | { kind: "failed" };

export async function createCategory(input: CreateCategoryInput): Promise<CreateCategoryResult> {
  try {
    const [created] = await db
      .insert(category)
      .values({
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        icon: input.icon,
      })
      .returning();

    if (!created) {
      return { kind: "failed" };
    }

    invalidateCategoryCache();
    return { kind: "created", category: created };
  } catch {
    return { kind: "duplicate" };
  }
}

export type UpdateCategoryInput = {
  slug: string;
  name?: string;
  description?: string | null;
  icon?: string;
};

export type UpdateCategoryResult =
  | { kind: "updated"; category: CategoryRecord }
  | { kind: "not-found" };

export async function updateCategory(input: UpdateCategoryInput): Promise<UpdateCategoryResult> {
  const updateValues: Partial<typeof category.$inferInsert> = {};
  if (input.name !== undefined) updateValues.name = input.name;
  if (input.description !== undefined) {
    updateValues.description = input.description ?? null;
  }
  if (input.icon !== undefined) updateValues.icon = input.icon;

  const [updated] = await db
    .update(category)
    .set(updateValues)
    .where(eq(category.slug, input.slug))
    .returning();

  if (!updated) {
    return { kind: "not-found" };
  }

  invalidateCategoryCache();
  return { kind: "updated", category: updated };
}

export type ArchiveCategoryResult =
  | { kind: "archived"; category: CategoryRecord }
  | { kind: "not-found" };

export async function archiveCategory(slug: string): Promise<ArchiveCategoryResult> {
  const [archived] = await db
    .update(category)
    .set({ isActive: false })
    .where(eq(category.slug, slug))
    .returning();

  if (!archived) {
    return { kind: "not-found" };
  }

  invalidateCategoryCache();
  return { kind: "archived", category: archived };
}
