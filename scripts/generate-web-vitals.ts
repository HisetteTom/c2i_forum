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
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  // 2. User interactions on homepage (triggers INP, CLS)
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(500);
  await page.mouse.wheel(0, -200);

  // Click around interactive elements
  const buttons = await page.$$("button, a");
  if (buttons.length > 0) {
    const target = buttons[Math.min(buttons.length - 1, sessionIndex % buttons.length)];
    try {
      await target.hover();
      await page.waitForTimeout(300);
      await target.click({ timeout: 2000 });
    } catch {
      // Ignore click intercept if covered
    }
  }
  await page.waitForTimeout(1000);

  // 3. Navigate to /login (hard reload to generate additional pageload Web Vitals)
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  // Input interactions to trigger INP
  const inputs = await page.$$("input");
  if (inputs.length > 0) {
    await inputs[0].click();
    await inputs[0].fill(`user_${sessionIndex}@student.junia.com`);
    await page.waitForTimeout(400);
  }

  // 4. Navigate to /dashboard and interact with navigation & feeds
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  const dashboardButtons = await page.$$("button[type='button']");
  if (dashboardButtons.length > 0) {
    const btn = dashboardButtons[sessionIndex % dashboardButtons.length];
    try {
      await btn.click({ timeout: 2000 });
      await page.waitForTimeout(500);
    } catch {}
  }

  // 5. Navigate back to / with SPA transition or reload
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);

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
