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
    await page.locator('button[type="submit"]').click();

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

    await expect.poll(() => requestCounts.tickets).toBe(1);
    expect(requestCounts.categories).toBe(1);
    expect(requestCounts.session).toBeLessThanOrEqual(2);
    expect(scriptUrls.some((url) => url.includes("markdown-editor"))).toBe(false);

    const initialJavaScriptBytes = await page.evaluate(() =>
      performance.getEntriesByType("resource").reduce((total, entry) => {
        // SAFETY: getEntriesByType("resource") returns PerformanceResourceTiming entries.
        const resource = entry as PerformanceResourceTiming;
        return total + (resource.encodedBodySize || 0);
      }, 0),
    );
    expect(initialJavaScriptBytes).toBeLessThan(1_500_000);

    await page
      .getByRole("button", { name: /new ticket/i })
      .first()
      .click();
    await expect(page.locator("#ticket-title")).toBeVisible();
    await expect.poll(() => scriptUrls.some((url) => url.includes("markdown-editor"))).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test("searches, filters, paginates, and opens ticket detail", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    await page.goto("/dashboard");
    await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.getByRole("menuitem", { name: "Open", exact: true }).click();
    const search = page.getByPlaceholder(/search by id/i);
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
    await page
      .getByRole("button", { name: /new ticket/i })
      .first()
      .click();

    await page.locator("#ticket-title").fill(createdTitle);
    await page.locator("#ticket-category").selectOption(e2eCategory.slug);
    await page.locator("#ticket-body").fill("Created by the isolated Playwright browser suite.");
    await page.locator('button[type="submit"]').click();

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
    await page.getByRole("button", { name: "Categories" }).first().click();
    await expect(page.getByText(/Category Taxonomy Control/i)).toBeVisible();
    expect(scriptUrls.some((url) => url.includes("category-icon-picker"))).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /choose icon/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => scriptUrls.some((url) => url.includes("category-icon-picker")))
      .toBe(true);
    await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(390);

    await page.getByPlaceholder(/search icons/i).fill("database");
    await page.getByRole("button", { name: "Database", exact: true }).click();
    await page.getByRole("button", { name: /use icon/i }).click();

    await page.getByPlaceholder(/display name/i).fill(categoryName);
    await page.getByPlaceholder(/stable-slug/i).fill("e2e-hardware-lab");
    await page.locator('button[type="submit"]').click();

    const categoryCard = page.getByLabel(`Category name: ${categoryName}`).locator("xpath=../..");
    await expect(categoryCard.locator('[data-category-icon="database"]')).toBeVisible();

    await categoryCard
      .getByRole("button", { name: new RegExp(`.*${categoryName}.*`, "i") })
      .click();
    await page.getByPlaceholder(/search icons/i).fill("processor");
    await page.getByRole("button", { name: "Processor", exact: true }).click();
    await page.getByRole("button", { name: /use icon/i }).click();
    await expect(categoryCard.locator('[data-category-icon="cpu"]')).toBeVisible();

    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "PATCH" &&
          response.url().endsWith("/api/forum/categories/e2e-hardware-lab"),
      ),
      categoryCard.getByRole("button", { name: /save/i }).click(),
    ]);
    expect(pageErrors).toEqual([]);
  });
});
