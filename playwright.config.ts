import { defineConfig, devices } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = dirname(fileURLToPath(import.meta.url));
const webUrl = "http://127.0.0.1:3101";
const serverUrl = "http://127.0.0.1:3100";
const databaseUrl = "postgresql://postgres:e2e-password@127.0.0.1:55432/c2i_forum_e2e";
const authSecret = "playwright-e2e-secret-with-at-least-32-characters";

process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(rootDirectory, ".cache/ms-playwright");

export default defineConfig({
  testDir: "./e2e",
  outputDir: "test-results",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["line"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: webUrl,
    headless: true,
    trace: "retain-on-failure",
    screenshot: "off",
    video: "off",
  },
  webServer: [
    {
      command: "bun apps/server/src/index.ts",
      cwd: rootDirectory,
      env: {
        PORT: "3100",
        NODE_ENV: "test",
        DATABASE_URL: databaseUrl,
        BETTER_AUTH_SECRET: authSecret,
        BETTER_AUTH_URL: serverUrl,
        CORS_ORIGIN: webUrl,
      },
      url: `${serverUrl}/readyz`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "bun run --filter web serve -- --host 127.0.0.1 --port 3101",
      cwd: rootDirectory,
      env: {
        VITE_SERVER_URL: serverUrl,
      },
      url: webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: join(rootDirectory, ".cache/playwright/auth.json"),
      },
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
    },
  ],
});
