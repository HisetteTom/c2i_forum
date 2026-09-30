import { expect, test, type Page } from "@playwright/test";

import { adminAccount } from "./support";

function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("authentication flow", () => {
  test("authenticates successfully with admin credentials", async ({ context, page }) => {
    const pageErrors = collectPageErrors(page);
    await context.clearCookies();
    await page.goto("/login");

    await page.locator('input[name="email"]').fill(adminAccount.email);
    await page.locator('input[name="password"]').fill(adminAccount.password);
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator("main")).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("rejects invalid non-junia emails client-side", async ({ context, page }) => {
    await context.clearCookies();
    await page.goto("/login");

    await page.locator('input[name="email"]').fill("attacker@external.com");
    await page.locator('input[name="password"]').fill("validPassword123");
    await page.locator('button[type="submit"]').click();

    await expect(page.locator("#email-error")).toBeVisible();
    await expect(page.getByText(/junia\.com/i)).toBeVisible();
  });

  test("rejects incorrect passwords with access denied", async ({ context, page }) => {
    await context.clearCookies();
    await page.goto("/login");

    await page.locator('input[name="email"]').fill(adminAccount.email);
    await page.locator('input[name="password"]').fill("wrongPassword999");
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/login$/);
  });
});
