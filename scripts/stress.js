import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

export const errorRate = new Rate("errors");

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const METRICS_TOKEN = __ENV.METRICS_AUTH_TOKEN || "";
const IMAGE_FILE_PATH = __ENV.IMAGE_PATH || "/home/tom/Pictures/Wallpapers/bg.png";

let imageBinary = null;
try {
  imageBinary = open(IMAGE_FILE_PATH, "b");
} catch {
  imageBinary = null;
}

let COOKIES = [];
try {
  COOKIES = JSON.parse(__ENV.AUTH_COOKIES_JSON || "[]");
} catch {
  COOKIES = [];
}

export const options = {
  stages: [
    { duration: "10s", target: 20 }, // Ramp-up to 20 virtual users
    { duration: "40s", target: 40 }, // Sustained load at 40 virtual users
    { duration: "10s", target: 0 }, // Ramp-down to 0 virtual users
  ],
  thresholds: {
    http_req_duration: ["p(95)<800", "p(99)<1500"], // 95% of requests under 800ms
    errors: ["rate<0.02"], // Error rate under 2%
  },
};

export default function () {
  const cookie = COOKIES.length > 0 ? COOKIES[__VU % COOKIES.length] : "";
  const authHeaders = {
    "Content-Type": "application/json",
  };
  if (cookie) {
    authHeaders.Cookie = cookie;
  }

  // 1. Health and Liveness Checks
  const healthRes = http.get(`${BASE_URL}/healthz`);
  if (!check(healthRes, { "health is 200": (r) => r.status === 200 })) {
    errorRate.add(1);
  }

  const readyRes = http.get(`${BASE_URL}/readyz`);
  if (!check(readyRes, { "ready is 200": (r) => r.status === 200 })) {
    errorRate.add(1);
  }

  // 2. Metrics endpoint
  if (METRICS_TOKEN) {
    const metricsRes = http.get(`${BASE_URL}/metrics`, {
      headers: { Authorization: `Bearer ${METRICS_TOKEN}` },
    });
    if (!check(metricsRes, { "metrics is 200": (r) => r.status === 200 })) {
      errorRate.add(1);
    }
  }

  // 3. User Read Operations: Categories, Tickets, Notifications
  const categoriesRes = http.get(`${BASE_URL}/api/forum/categories`, { headers: authHeaders });
  if (!check(categoriesRes, { "categories is 200": (r) => r.status === 200 })) {
    errorRate.add(1);
  }

  let categories = [];
  try {
    categories = JSON.parse(categoriesRes.body).categories || [];
  } catch {}
  const catSlug = categories.length > 0 ? categories[__ITER % categories.length].slug : "wifi";

  // Ticket feed
  const ticketsRes = http.get(`${BASE_URL}/api/tickets?limit=15`, { headers: authHeaders });
  const ticketsOk = check(ticketsRes, { "ticket feed is 200": (r) => r.status === 200 });
  if (!ticketsOk) {
    errorRate.add(1);
  }

  let tickets = [];
  try {
    tickets = JSON.parse(ticketsRes.body).tickets || [];
  } catch {}

  // Search tickets
  const searchRes = http.get(`${BASE_URL}/api/tickets?search=wifi`, { headers: authHeaders });
  if (!check(searchRes, { "ticket search is 200": (r) => r.status === 200 })) {
    errorRate.add(1);
  }

  // Single ticket detail view
  let activeTicketId = null;
  if (tickets.length > 0) {
    const sampleTicket = tickets[__ITER % tickets.length];
    activeTicketId = sampleTicket.id;
    const detailRes = http.get(`${BASE_URL}/api/tickets/${sampleTicket.id}`, {
      headers: authHeaders,
    });
    if (!check(detailRes, { "ticket detail is 200": (r) => r.status === 200 })) {
      errorRate.add(1);
    }
  }

  // Notifications feed
  const notifRes = http.get(`${BASE_URL}/api/notifications`, { headers: authHeaders });
  if (!check(notifRes, { "notifications is 200": (r) => r.status === 200 })) {
    errorRate.add(1);
  }

  // 4. User Mutation Actions (Replies, Image Uploads, Ticket Creation, Solution Marks, Reports)
  const actionRoll = (__ITER + __VU) % 10;

  // Action A: Create Reply / Comment on an existing ticket (30% of iterations)
  if (actionRoll < 3 && activeTicketId) {
    const commentRes = http.post(
      `${BASE_URL}/api/tickets/${activeTicketId}/comments`,
      JSON.stringify({
        body: `Load test reply from VU #${__VU} [iteration ${__ITER}]. Diagnostic response verified.`,
      }),
      { headers: authHeaders },
    );
    const commentOk = check(commentRes, {
      "comment create valid (201 or 429)": (r) => r.status === 201 || r.status === 429,
    });
    if (!commentOk) errorRate.add(1);

    if (commentRes.status === 201) {
      try {
        const commentData = JSON.parse(commentRes.body);
        if (commentData.comment && commentData.comment.id) {
          // Set solution on ticket
          const solRes = http.post(
            `${BASE_URL}/api/tickets/${activeTicketId}/solution`,
            JSON.stringify({ commentId: commentData.comment.id }),
            { headers: authHeaders },
          );
          check(solRes, {
            "solution set valid (200, 403, 409, 429)": (r) =>
              r.status === 200 || r.status === 403 || r.status === 409 || r.status === 429,
          });
        }
      } catch {}
    }
  }

  // Action B: Image Upload Workflow (Authorize -> S3 Upload -> Complete -> Get URL) (20% of iterations)
  if (actionRoll >= 3 && actionRoll < 5 && imageBinary) {
    const authImageRes = http.post(
      `${BASE_URL}/api/images/authorize`,
      JSON.stringify({
        fileName: "bg.png",
        contentType: "image/png",
        size: 70153,
      }),
      { headers: authHeaders },
    );

    const authImageOk = check(authImageRes, {
      "image authorize valid": (r) => r.status === 201 || r.status === 429,
    });
    if (!authImageOk) errorRate.add(1);

    if (authImageRes.status === 201) {
      try {
        const authData = JSON.parse(authImageRes.body);
        if (authData.uploadUrl && authData.id) {
          // Direct S3/RustFS PUT upload with binary
          const uploadRes = http.put(authData.uploadUrl, imageBinary, {
            headers: { "Content-Type": "image/png" },
          });
          const uploadOk = check(uploadRes, {
            "image binary put is 200/204": (r) => r.status === 200 || r.status === 204,
          });
          if (!uploadOk) errorRate.add(1);

          if (uploadRes.status === 200 || uploadRes.status === 204) {
            // Complete upload on forum server
            const completeRes = http.post(`${BASE_URL}/api/images/${authData.id}/complete`, null, {
              headers: authHeaders,
            });
            if (!check(completeRes, { "image complete is 200": (r) => r.status === 200 })) {
              errorRate.add(1);
            }

            // Fetch image URL
            const urlRes = http.get(`${BASE_URL}/api/images/${authData.id}/url`, {
              headers: authHeaders,
            });
            if (!check(urlRes, { "image url is 200": (r) => r.status === 200 })) {
              errorRate.add(1);
            }
          }
        }
      } catch {}
    }
  }

  // Action C: Create a new Ticket (10% of iterations)
  if (actionRoll === 5) {
    const newTicketRes = http.post(
      `${BASE_URL}/api/tickets`,
      JSON.stringify({
        title: `Stress Test Ticket from VU #${__VU} [iter ${__ITER}]`,
        body: "Automated simulation ticket created during comprehensive user-side load verification.",
        categorySlug: catSlug,
      }),
      { headers: authHeaders },
    );
    const newTicketOk = check(newTicketRes, {
      "ticket create valid (201 or 429)": (r) => r.status === 201 || r.status === 429,
    });
    if (!newTicketOk) errorRate.add(1);
  }

  // Action D: Mark all notifications as read (10% of iterations)
  if (actionRoll === 6) {
    const readAllRes = http.patch(`${BASE_URL}/api/notifications/read-all`, null, {
      headers: authHeaders,
    });
    if (!check(readAllRes, { "notifications read-all is 200": (r) => r.status === 200 })) {
      errorRate.add(1);
    }
  }

  // Action E: Submit Content Report (10% of iterations)
  if (actionRoll === 7 && activeTicketId) {
    const reportRes = http.post(
      `${BASE_URL}/api/forum/reports`,
      JSON.stringify({
        ticketId: activeTicketId,
        reason: "OTHER",
        detail: "Stress test quality check report",
      }),
      { headers: authHeaders },
    );
    check(reportRes, {
      "report create valid (201, 409, or 429)": (r) =>
        r.status === 201 || r.status === 409 || r.status === 429,
    });
  }

  sleep(0.05 + Math.random() * 0.1);
}
