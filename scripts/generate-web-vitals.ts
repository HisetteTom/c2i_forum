import { chromium } from "@playwright/test";

const BASE_URL = process.env.VITE_DEV_SERVER_URL || "http://localhost:3001";
const SESSIONS = 6;

async function runSession(sessionIndex: number) {
  const browser = await chromium.launch({
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 C2I-Bot/${sessionIndex}`,
  });

  const page = await context.newPage();

  console.log(`\x1b[36m[Session ${sessionIndex + 1}/${SESSIONS}]\x1b[0m Starting session...`);

  // 1. Initial Page Load (triggers TTFB, FCP, LCP)
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 5000 });
    await page.waitForTimeout(300);
  } catch {}

  // 2. User interactions on homepage (triggers INP, CLS)
  try {
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(200);
    await page.mouse.wheel(0, -200);

    const buttons = await page.$$("button, a");
    if (buttons.length > 0) {
      const target = buttons[Math.min(buttons.length - 1, sessionIndex % buttons.length)];
      await target.hover().catch(() => {});
      await page.waitForTimeout(100);
      await target.click({ timeout: 1500 }).catch(() => {});
    }
    await page.waitForTimeout(300);
  } catch {}

  // 3. Navigate to /login (hard reload to generate additional pageload Web Vitals)
  try {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded", timeout: 5000 });
    await page.waitForTimeout(300);

    const inputs = await page.$$("input");
    if (inputs.length > 0) {
      await inputs[0].click({ timeout: 1500 }).catch(() => {});
      await inputs[0].fill(`user_${sessionIndex}@student.junia.com`).catch(() => {});
      await page.waitForTimeout(200);
    }
  } catch {}

  // 4. Navigate to /dashboard (or click into it) to interact with dashboard components
  try {
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "domcontentloaded", timeout: 5000 });
    await page.waitForTimeout(300);
    const dashboardButtons = await page.$$("button[type='button']");
    if (dashboardButtons.length > 0) {
      const btn = dashboardButtons[sessionIndex % dashboardButtons.length];
      await btn.click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(200);
    }
  } catch {}

  // 5. Navigate back to / with SPA transition or reload
  try {
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 5000 });
    await page.waitForTimeout(300);
  } catch {}

  // Flush Sentry buffer before closing
  await page.evaluate(() => {
    // SAFETY: Window may optionally have Sentry attached when running in browser context.
    const win = window as typeof window & {
      Sentry?: { flush?: (timeoutMs: number) => Promise<boolean> };
    };
    if (win.Sentry?.flush) {
      return win.Sentry.flush(2000);
    }
    return Promise.resolve(true);
  });

  await page.waitForTimeout(1500);
  await context.close();
  await browser.close();
  console.log(`\x1b[32m[Session ${sessionIndex + 1}/${SESSIONS}]\x1b[0m Completed successfully.`);
}

async function main() {
  console.log(`\x1b[35m=== Generating Web Vitals and User Sessions ===\x1b[0m`);
  console.log(`Target: ${BASE_URL}`);

  for (let i = 0; i < SESSIONS; i++) {
    await runSession(i);
  }

  console.log(`\x1b[35m=== Done! Generated ${SESSIONS} browser sessions ===\x1b[0m`);
}

main().catch((err) => {
  console.error("Error generating Web Vitals traffic:", err);
  process.exit(1);
});
