import { beforeEach, describe, expect, it } from "bun:test";
import { resetDatabase } from "./test-utils";
import {
  archiveCategory,
  createCategory,
  invalidateCategoryCache,
  listCategories,
  updateCategory,
} from "../server/category-service";

beforeEach(resetDatabase);

describe("Category Service unit tests", () => {
  it("creates, updates, lists, and archives categories directly via service", async () => {
    // 1. Create category
    const createRes = await createCategory({
      name: "Hardware Diagnostics",
      slug: "hardware-diag",
      description: "PC, Lab equipment, and hardware issues",
      icon: "cpu",
    });
    expect(createRes.kind).toBe("created");
    if (createRes.kind === "created") {
      expect(createRes.category.name).toBe("Hardware Diagnostics");
      expect(createRes.category.slug).toBe("hardware-diag");
    }

    // 2. Duplicate slug prevention
    const dupeRes = await createCategory({
      name: "Hardware Dupe",
      slug: "hardware-diag",
      icon: "cpu",
    });
    expect(dupeRes.kind).toBe("duplicate");

    // 3. List active categories
    const activeList = await listCategories({ includeArchived: false, isTest: true });
    expect(activeList.length).toBe(1);
    expect(activeList[0]?.slug).toBe("hardware-diag");

    // 4. Update category
    const updateRes = await updateCategory({
      slug: "hardware-diag",
      name: "Hardware & Lab Equipment",
      description: "Updated description",
    });
    expect(updateRes.kind).toBe("updated");
    if (updateRes.kind === "updated") {
      expect(updateRes.category.name).toBe("Hardware & Lab Equipment");
      expect(updateRes.category.description).toBe("Updated description");
    }

    // 5. Update non-existent category
    const missingUpdate = await updateCategory({
      slug: "non-existent-slug",
      name: "Ghost Category",
    });
    expect(missingUpdate.kind).toBe("not-found");

    // 6. Archive category
    const archiveRes = await archiveCategory("hardware-diag");
    expect(archiveRes.kind).toBe("archived");
    if (archiveRes.kind === "archived") {
      expect(archiveRes.category.isActive).toBe(false);
    }

    // 7. Verify listing with and without archived
    const activeAfterArchive = await listCategories({ includeArchived: false, isTest: true });
    expect(activeAfterArchive.length).toBe(0);

    const allAfterArchive = await listCategories({ includeArchived: true, isTest: true });
    expect(allAfterArchive.length).toBe(1);

    // 8. Cache invalidation helper
    expect(() => invalidateCategoryCache()).not.toThrow();
  });
});
