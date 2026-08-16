import { expect, test, type Page } from "@playwright/test";

import { e2eAccount, e2eCategory, seededTicketTitle } from "./support";

function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("authenticated ticket workspace", () => {
  test("logs in through the public form", async ({ context, page }) => {
    const pageErrors = collectPageErrors(page);
    await context.clearCookies();
    await page.goto("/login");

    await page.locator('input[name="email"]').fill(e2eAccount.email);
    await page.locator('input[name="password"]').fill(e2eAccount.password);
    await page.getByRole("button", { name: "ESTABLISH_CONNECTION" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("deduplicates initial data and defers the editor bundle", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    const requestCounts = {
      session: 0,
      tickets: 0,
      categories: 0,
    };
    const scriptUrls: string[] = [];

    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() === "GET") {
        if (url.pathname === "/api/auth/get-session") requestCounts.session += 1;
        if (url.pathname === "/api/tickets") requestCounts.tickets += 1;
        if (url.pathname === "/api/forum/categories") requestCounts.categories += 1;
      }
      if (request.resourceType() === "script") scriptUrls.push(request.url());
    });

    await page.goto("/dashboard");
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: new RegExp(e2eCategory.name) })).toBeAttached();

    await expect
      .poll(() => requestCounts)
      .toEqual({
        session: 1,
        tickets: 1,
        categories: 1,
      });
    expect(scriptUrls.some((url) => url.includes("markdown-editor"))).toBe(false);

    const initialJavaScriptBytes = await page.evaluate(() =>
      performance.getEntriesByType("resource").reduce((total, entry) => {
        // SAFETY: getEntriesByType("resource") returns PerformanceResourceTiming entries.
        const resource = entry as PerformanceResourceTiming;
        return total + (resource.encodedBodySize || 0);
      }, 0),
    );
    expect(initialJavaScriptBytes).toBeLessThan(1_500_000);

    await page.getByRole("button", { name: /NEW_TICKET/ }).click();
    await expect(page.getByLabel("TICKET_TITLE")).toBeVisible();
    await expect.poll(() => scriptUrls.some((url) => url.includes("markdown-editor"))).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test("searches, filters, paginates, and opens ticket detail", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    await page.goto("/dashboard");
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "OPEN", exact: true }).click();
    const search = page.getByPlaceholder("search by id, title or content...");
    await search.fill(seededTicketTitle(7));
    await expect(page.getByText(seededTicketTitle(7), { exact: true })).toBeVisible();
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toHaveCount(0);

    await search.clear();
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.getByText(seededTicketTitle(5), { exact: true })).toBeVisible();

    await page.getByText(seededTicketTitle(5), { exact: true }).click();
    await expect(page.getByText(`Diagnostic details for ${seededTicketTitle(5)}.`)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("creates a ticket from the lazy-loaded editor", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    const createdTitle = "E2E ticket created through Playwright";

    await page.goto("/dashboard");
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /NEW_TICKET/ }).click();

    await page.getByLabel("TICKET_TITLE").fill(createdTitle);
    await page.getByLabel("SYSTEM_CATEGORY").selectOption(e2eCategory.slug);
    await page
      .getByLabel("Describe steps to reproduce, errors seen, diagnostics, etc.")
      .fill("Created by the isolated Playwright browser suite.");
    await page.getByRole("button", { name: "SUBMIT_TICKET" }).click();

    await expect(page.getByText(createdTitle, { exact: true })).toBeVisible();
    await expect(page.getByText("Created by the isolated Playwright browser suite.")).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("creates and changes a category icon on mobile", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    const categoryName = "E2E Hardware Lab";
    const scriptUrls: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scriptUrls.push(request.url());
    });

    await page.goto("/dashboard");
    await page.getByRole("button", { name: /^CATEGORIES/ }).click();
    await expect(page.getByText("CATEGORY_TAXONOMY_CONTROL", { exact: true })).toBeVisible();
    expect(scriptUrls.some((url) => url.includes("category-icon-picker"))).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "CHOOSE_ICON", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "CATEGORY_ICON_LIBRARY" });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => scriptUrls.some((url) => url.includes("category-icon-picker")))
      .toBe(true);
    await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(390);

    await page.getByPlaceholder("Search icons...").fill("database");
    await page.getByRole("button", { name: "Database", exact: true }).click();
    await page.getByRole("button", { name: "USE_ICON", exact: true }).click();

    await page.getByPlaceholder("Display name").fill(categoryName);
    await page.getByPlaceholder("stable-slug").fill("e2e-hardware-lab");
    await page.getByRole("button", { name: "CREATE", exact: true }).click();

    const categoryCard = page.getByLabel(`Category name: ${categoryName}`).locator("xpath=../..");
    await expect(categoryCard.locator('[data-category-icon="database"]')).toBeVisible();

    await categoryCard.getByRole("button", { name: `CHANGE_ICON: ${categoryName}` }).click();
    await page.getByPlaceholder("Search icons...").fill("processor");
    await page.getByRole("button", { name: "Processor", exact: true }).click();
    await page.getByRole("button", { name: "USE_ICON", exact: true }).click();
    await expect(categoryCard.locator('[data-category-icon="cpu"]')).toBeVisible();

    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "PATCH" &&
          response.url().endsWith("/api/forum/categories/e2e-hardware-lab"),
      ),
      categoryCard.getByRole("button", { name: "SAVE", exact: true }).click(),
    ]);
    expect(pageErrors).toEqual([]);
  });
});
