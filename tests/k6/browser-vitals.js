import { browser } from "k6/browser";
import { check } from "k6";

// IMPORTANT: run against a PRODUCTION build, not the Vite dev server.
// Dev server serves unbundled /src/... modules — Sentry shows current vitals
// are polluted by dev-mode traffic. Build + preview first:
//   cd apps/web && bun run build && bun run serve   # vite preview on :4173
//   k6 run -e APP_URL=http://localhost:4173 tests/k6/browser-vitals.js

export const options = {
  scenarios: {
    ui_vitals: {
      executor: "constant-vus",
      vus: 1,
      duration: "20s",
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

const BASE_URL = __ENV.APP_URL || "http://localhost:3001";

export default async function () {
  const page = await browser.newPage();

  try {
    await page.goto(BASE_URL);
    check(page, {
      "landing page loaded": () => page.locator("main").isVisible(),
    });

    await page.goto(`${BASE_URL}/dashboard`);
    const navBtn = page.locator("button, a").first();
    if (await navBtn.isVisible()) {
      await navBtn.click();
    }
  } finally {
    await page.close();
  }
}
