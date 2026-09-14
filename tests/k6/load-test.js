import http from "k6/http";
import { check, group, sleep } from "k6";

export const options = {
  stages: [
    { duration: "10s", target: 10 }, // Ramp up to 10 virtual users
    { duration: "30s", target: 25 }, // Steady load at 25 virtual users
    { duration: "10s", target: 0 }, // Ramp down
  ],
  thresholds: {
    http_req_duration: ["p(95)<200"], // 95% of requests must complete below 200ms
    http_req_failed: ["rate<0.01"], // Less than 1% failure rate
  },
};

const BASE_URL = __ENV.TARGET_URL || "http://localhost:3000";
const AUTH_COOKIE = __ENV.AUTH_COOKIE || ""; // e.g. 'better-auth.session_token=…'
const headers = AUTH_COOKIE ? { Cookie: AUTH_COOKIE } : {};

export default function () {
  group("Session Status", () => {
    const res = http.get(`${BASE_URL}/api/forum/session`, { headers });
    check(res, {
      "status is 200": (r) => r.status === 200,
      "TTFB < 100ms": (r) => r.timings.waiting < 100,
    });
  });

  group("Categories Listing", () => {
    const res = http.get(`${BASE_URL}/api/forum/categories`, { headers });
    check(res, {
      "categories status is 200": (r) => r.status === 200,
      "categories TTFB < 150ms": (r) => r.timings.waiting < 150,
    });
  });

  group("Ticket Feed Query", () => {
    const res = http.get(`${BASE_URL}/api/tickets?page=1&limit=20`, { headers });
    check(res, {
      "tickets query status is 200": (r) => r.status === 200,
      "tickets TTFB < 200ms": (r) => r.timings.waiting < 200,
    });
  });

  sleep(1);
}
