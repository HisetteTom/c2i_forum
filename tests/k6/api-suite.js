import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

export const errorRate = new Rate("errors");
export const ttfbTrend = new Trend("endpoint_ttfb");

const mode = __ENV.TEST_MODE || "standard";

let stages = [
  { duration: "10s", target: 10 },
  { duration: "30s", target: 50 },
  { duration: "15s", target: 100 },
  { duration: "10s", target: 0 },
];

if (mode === "quick") {
  stages = [
    { duration: "5s", target: 5 },
    { duration: "10s", target: 10 },
    { duration: "3s", target: 0 },
  ];
} else if (mode === "stress") {
  stages = [
    { duration: "15s", target: 50 },
    { duration: "45s", target: 100 },
    { duration: "15s", target: 0 },
  ];
}

export const options = {
  stages,
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<200"],
    "http_req_duration{name:GET /healthz}": ["p(95)<30"],
    "http_req_duration{name:GET /readyz}": ["p(95)<30"],
    "http_req_duration{name:GET /api/auth/get-session}": ["p(95)<50"],
    "http_req_duration{name:GET /api/forum/categories}": ["p(95)<50"],
    "http_req_duration{name:GET /api/tickets feed}": ["p(95)<50"],
    "http_req_duration{name:GET /api/tickets search}": ["p(95)<100"],
    "http_req_duration{name:GET /api/tickets/:id}": ["p(95)<100"],
    "http_req_duration{name:GET /api/tickets/:id (comments)}": ["p(95)<100"],
    "http_req_duration{name:POST /api/tickets}": ["p(95)<150"],
    "http_req_duration{name:POST /api/tickets/:id/comments}": ["p(95)<150"],
    "http_req_duration{name:GET /api/notifications}": ["p(95)<100"],
    "http_req_duration{name:POST /api/images/authorize}": ["p(95)<150"],
  },
  insecureSkipTLSVerify: true,
};

const BASE_URL = __ENV.TARGET_URL || "http://localhost:3004";
const AUTH_COOKIE = __ENV.AUTH_COOKIE || "";
const authHeaders = {
  "Content-Type": "application/json",
};
if (AUTH_COOKIE) {
  authHeaders.Cookie = AUTH_COOKIE;
}

export function setup() {
  const setupHeaders = {};
  if (AUTH_COOKIE) {
    setupHeaders.Cookie = AUTH_COOKIE;
  }
  let ticketId = __ENV.TICKET_ID || "";
  let categorySlug = "wifi";

  // Discover valid category slug
  const catRes = http.get(`${BASE_URL}/api/forum/categories`, { headers: setupHeaders });
  if (catRes.status === 200) {
    try {
      const data = JSON.parse(catRes.body);
      const categories = Array.isArray(data) ? data : data.categories;
      if (categories && categories.length > 0) {
        categorySlug = categories[0].slug || "wifi";
      }
    } catch {}
  }

  // Discover valid ticket ID
  if (!ticketId) {
    const ticketRes = http.get(`${BASE_URL}/api/tickets?page=1&limit=5`, { headers: setupHeaders });
    if (ticketRes.status === 200) {
      try {
        const data = JSON.parse(ticketRes.body);
        const tickets = data.tickets || [];
        if (tickets.length > 0) {
          ticketId = tickets[0].id;
        }
      } catch {}
    }
  }

  return { ticketId, categorySlug };
}

export default function (data) {
  const ticketId = data.ticketId;
  const categorySlug = data.categorySlug;

  // 1. Health & Readiness
  group("01_System_Health", () => {
    const health = http.get(`${BASE_URL}/healthz`, {
      tags: { name: "GET /healthz" },
    });
    check(health, { "healthz status 200": (r) => r.status === 200 });

    const ready = http.get(`${BASE_URL}/readyz`, {
      tags: { name: "GET /readyz" },
    });
    check(ready, { "readyz status 200": (r) => r.status === 200 });
  });

  // 2. Auth Session Check
  group("02_Auth_Session", () => {
    const session = http.get(`${BASE_URL}/api/auth/get-session`, {
      headers: authHeaders,
      tags: { name: "GET /api/auth/get-session" },
    });
    check(session, { "session status 200": (r) => r.status === 200 });
  });

  // 3. Category Listing
  group("03_Categories", () => {
    const cat = http.get(`${BASE_URL}/api/forum/categories`, {
      headers: authHeaders,
      tags: { name: "GET /api/forum/categories" },
    });
    check(cat, { "categories status 200": (r) => r.status === 200 });
  });

  // 4. Ticket Feed (Pagination & Default View)
  group("04_Tickets_Feed", () => {
    const feed = http.get(`${BASE_URL}/api/tickets?page=1&limit=20`, {
      headers: authHeaders,
      tags: { name: "GET /api/tickets feed" },
    });
    check(feed, { "tickets feed status 200": (r) => r.status === 200 });
  });

  // 5. Ticket Search & Category Filtering
  group("05_Tickets_Search_Filter", () => {
    const search = http.get(`${BASE_URL}/api/tickets?q=wifi&category=${categorySlug}`, {
      headers: authHeaders,
      tags: { name: "GET /api/tickets search" },
    });
    check(search, { "ticket search status 200": (r) => r.status === 200 });
  });

  // 6. Ticket Detail & Comments
  if (ticketId) {
    group("06_Ticket_Detail_And_Comments", () => {
      const detail = http.get(`${BASE_URL}/api/tickets/${ticketId}`, {
        headers: authHeaders,
        tags: { name: "GET /api/tickets/:id" },
      });
      check(detail, { "ticket detail status 200": (r) => r.status === 200 });

      const comments = http.get(`${BASE_URL}/api/tickets/${ticketId}?commentsCursor=`, {
        headers: authHeaders,
        tags: { name: "GET /api/tickets/:id (comments)" },
      });
      check(comments, { "comments status 200": (r) => r.status === 200 });
    });
  }

  // 7. Notification Inbox
  group("07_Notifications", () => {
    const notifs = http.get(`${BASE_URL}/api/notifications`, {
      headers: authHeaders,
      tags: { name: "GET /api/notifications" },
    });
    check(notifs, { "notifications status 200": (r) => r.status === 200 });
  });

  // 8. Image Authorization Endpoint (Periodic)
  if (__ITER % 8 === 0) {
    group("08_Image_Authorize", () => {
      const imgAuth = http.post(
        `${BASE_URL}/api/images/authorize`,
        JSON.stringify({
          fileName: `bench-${__VU}-${Date.now()}.png`,
          contentType: "image/png",
          size: 1024,
        }),
        {
          headers: authHeaders,
          tags: { name: "POST /api/images/authorize" },
          responseCallback: http.expectedStatuses(201, 429),
        },
      );
      const imgOk = check(imgAuth, {
        "image authorize 201 or 429": (r) => r.status === 201 || r.status === 429,
      });
      if (!imgOk) {
        console.warn(`Image auth error [${imgAuth.status}]: ${imgAuth.body}`);
      }
    });
  }

  // 9. Periodic Mutation (Create Ticket / Comment every N iterations to avoid DB pollution)
  if (__ITER % 6 === 0) {
    group("09_Mutations", () => {
      const uniqueSuffix = `${__VU}-${__ITER}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const createTicket = http.post(
        `${BASE_URL}/api/tickets`,
        JSON.stringify({
          categorySlug,
          title: `Benchmark load ticket ${uniqueSuffix}`,
          body: `Benchmark ticket body verification payload ${uniqueSuffix}`,
        }),
        {
          headers: authHeaders,
          tags: { name: "POST /api/tickets" },
          responseCallback: http.expectedStatuses(201, 429),
        },
      );
      const ticketCreated = check(createTicket, {
        "create ticket 201 or 429": (r) => r.status === 201 || r.status === 429,
      });

      if (ticketCreated && createTicket.status === 201) {
        try {
          const createdData = JSON.parse(createTicket.body);
          const newTicketId = createdData.ticket?.id;
          if (newTicketId) {
            const createComment = http.post(
              `${BASE_URL}/api/tickets/${newTicketId}/comments`,
              JSON.stringify({
                body: `Benchmark comment body verification payload ${uniqueSuffix}`,
              }),
              {
                headers: authHeaders,
                tags: { name: "POST /api/tickets/:id/comments" },
                responseCallback: http.expectedStatuses(201, 429),
              },
            );
            check(createComment, {
              "create comment 201 or 429": (r) => r.status === 201 || r.status === 429,
            });
          }
        } catch {}
      }
    });
  }

  sleep(0.5);
}
