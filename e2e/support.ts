import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const e2eAccount = {
  email: "playwright.admin@junia.com",
  password: "playwright-password-123",
  name: "Playwright Admin",
} as const;

export const adminAccount = e2eAccount;

export const e2eCategory = {
  name: "E2E Network",
  slug: "e2e-network",
  description: "Deterministic category for browser tests",
  icon: "network",
} as const;

export const authStatePath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../.cache/playwright/auth.json",
);

export function seededTicketTitle(ticketNumber: number) {
  return `E2E support ticket ${String(ticketNumber).padStart(2, "0")}`;
}
