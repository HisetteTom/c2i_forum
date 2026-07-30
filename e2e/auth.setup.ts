import { expect, test as setup } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import { authStatePath, e2eAccount, seededTicketTitle } from "./support";

setup("authenticate through the login form", async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(e2eAccount.email);
  await page.locator('input[name="password"]').fill(e2eAccount.password);
  await page.getByRole("button", { name: "ESTABLISH_CONNECTION" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(seededTicketTitle(25), { exact: true })).toBeVisible();

  await mkdir(dirname(authStatePath), { recursive: true });
  await page.context().storageState({ path: authStatePath });
});
