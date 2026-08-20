import { chromium } from "k6/experimental/browser";
import { check } from "k6";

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
  const browser = chromium.launch({ headless: true });
  const page = browser.newPage();

  try {
    // 1. Visit landing page
    await page.goto(BASE_URL);
    check(page, {
      "landing page loaded": () => page.locator("main").isVisible(),
    });

    // 2. Visit dashboard
    await page.goto(`${BASE_URL}/dashboard`);
    const navBtn = page.locator("button, a").first();
    if (await navBtn.isVisible()) {
      await navBtn.click();
    }
  } finally {
    page.close();
    browser.close();
  }
}
