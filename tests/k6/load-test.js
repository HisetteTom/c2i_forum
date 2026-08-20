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

export default function () {
  group("Health & System Status", () => {
    const res = http.get(`${BASE_URL}/api/health`);
    check(res, {
      "status is 200": (r) => r.status === 200,
      "TTFB < 100ms": (r) => r.timings.waiting < 100,
    });
  });

  group("Categories Listing", () => {
    const res = http.get(`${BASE_URL}/api/categories`);
    check(res, {
      "categories status is 200": (r) => r.status === 200,
      "categories TTFB < 150ms": (r) => r.timings.waiting < 150,
    });
  });

  group("Ticket Feed Query", () => {
    const res = http.get(`${BASE_URL}/api/tickets?page=1&status=ALL`);
    check(res, {
      "tickets query status is 200": (r) => r.status === 200,
      "tickets TTFB < 200ms": (r) => r.timings.waiting < 200,
    });
  });

  sleep(1);
}
