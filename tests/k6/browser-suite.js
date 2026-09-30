import { browser } from "k6/browser";
import { check, sleep } from "k6";

const mode = __ENV.TEST_MODE || "standard";
const duration = mode === "quick" ? "15s" : "30s";

export const options = {
  scenarios: {
    ui_vitals_suite: {
      executor: "constant-vus",
      vus: 1,
      duration,
      options: {
        browser: {
          type: "chromium",
        },
      },
    },
  },
  thresholds: {
    browser_web_vital_inp: ["p(95)<200"], // INP target <= 200ms
    browser_web_vital_lcp: ["p(95)<2500"], // LCP target <= 2.5s
    browser_web_vital_fcp: ["p(95)<1800"], // FCP target <= 1.8s
  },
};

const BASE_URL = __ENV.APP_URL || "http://localhost:4173";
const AUTH_COOKIE = __ENV.AUTH_COOKIE || "";
const TICKET_ID = __ENV.TICKET_ID || "";

export default async function () {
  const page = await browser.newPage();

  if (AUTH_COOKIE) {
    try {
      await page.setExtraHTTPHeaders({ Cookie: AUTH_COOKIE });
    } catch {}
  }

  try {
    // 1. Landing Page Navigation & Interaction (FCP, LCP, CLS)
    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    check(page, {
      "landing page loaded": () => page.locator("main").isVisible(),
    });

    await page.evaluate(() => window.scrollBy(0, 300)).catch(() => {});
    const navButtons = page.locator("button, a");
    if ((await navButtons.count()) > 0) {
      await navButtons
        .first()
        .focus()
        .catch(() => {});
    }

    // 2. Login Page Flow
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    const emailInput = page.locator('input[type="email"], input[name="email"]');
    if (await emailInput.isVisible()) {
      await emailInput.fill("student@junia.com").catch(() => {});
    }

    // 3. Authenticated Dashboard Workspace
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    const searchInput = page.locator('input[placeholder*="Search" i], input[type="search"]');
    if (await searchInput.isVisible()) {
      await searchInput.fill("wifi").catch(() => {});
    }

    // Filter interaction
    await page
      .evaluate(() => {
        const buttons = Array.from(document.querySelectorAll("button"));
        const target = buttons.find(
          (b) =>
            b.textContent && (b.textContent.includes("Wi-Fi") || b.textContent.includes("All")),
        );
        target?.click();
      })
      .catch(() => {});

    // 4. Ticket Detail Inspection
    if (TICKET_ID) {
      await page.goto(`${BASE_URL}/dashboard?ticketId=${TICKET_ID}`, {
        waitUntil: "domcontentloaded",
      });
      check(page, {
        "ticket detail loaded": () => page.locator("article, section").first().isVisible(),
      });
    }

    // 5. Sentry Telemetry Flush
    await page
      .evaluate(() => {
        const win = window;
        if (win.Sentry?.flush) {
          return win.Sentry.flush(2000);
        }
        return Promise.resolve(true);
      })
      .catch(() => {});

    sleep(1);
  } finally {
    await page.close();
  }
}
