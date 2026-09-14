import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend, Counter } from "k6/metrics";

// Custom Performance and Quality Metrics
export const errorRate = new Rate("errors");
export const imageUploadDuration = new Trend("image_upload_duration");
export const imageCompleteDuration = new Trend("image_complete_duration");
export const ticketCreateDuration = new Trend("ticket_create_duration");
export const ticketSearchDuration = new Trend("ticket_search_duration");

export const ticketsCreated = new Counter("tickets_created");
export const commentsCreated = new Counter("comments_created");
export const imagesUploaded = new Counter("images_uploaded");
export const notificationsRead = new Counter("notifications_read");
export const solutionsMarked = new Counter("solutions_marked");
export const reportsSubmitted = new Counter("reports_submitted");

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const METRICS_TOKEN = __ENV.METRICS_AUTH_TOKEN || "";
const IMAGE_PATH_SMALL = __ENV.IMAGE_PATH_SMALL || "./scripts/fixtures/stress-test-small.png";
const IMAGE_PATH_MEDIUM = __ENV.IMAGE_PATH_MEDIUM || "./scripts/fixtures/stress-test-medium.png";

let smallImageBinary = null;
let mediumImageBinary = null;

try {
  smallImageBinary = open(IMAGE_PATH_SMALL, "b");
} catch {
  smallImageBinary = null;
}

try {
  mediumImageBinary = open(IMAGE_PATH_MEDIUM, "b");
} catch {
  mediumImageBinary = null;
}

let COOKIES = [];
try {
  COOKIES = JSON.parse(__ENV.AUTH_COOKIES_JSON || "[]");
} catch {
  COOKIES = [];
}

// 5-Minute 100-User Staged Execution Profile
export const options = {
  stages: [
    { duration: "30s", target: 30 }, // Ramp-up to 30 VUs
    { duration: "30s", target: 100 }, // Ramp-up to 100 VUs
    { duration: "3m", target: 100 }, // Sustained peak load at 100 VUs
    { duration: "30s", target: 30 }, // Ramp-down to 30 VUs
    { duration: "30s", target: 0 }, // Ramp-down to 0 VUs
  ],
  thresholds: {
    http_req_duration: ["p(95)<1500", "p(99)<3000"], // 95% of requests under 1.5s
    errors: ["rate<0.05"], // Error rate strictly below 5%
    image_upload_duration: ["p(95)<2500"],
    // Per-endpoint budgets (prod p95 baselines: categories 79ms, tickets 129ms,
    // detail 228ms, notifications 110ms) — catch regressions, not just collapse
    "http_req_duration{name:GET /api/auth/get-session}": ["p(95)<100"],
    "http_req_duration{name:GET /api/forum/categories}": ["p(95)<200"],
    "http_req_duration{name:GET /api/tickets search}": ["p(95)<300"],
    "http_req_duration{name:GET /api/tickets detail}": ["p(95)<300"],
    "http_req_duration{name:GET /api/notifications}": ["p(95)<200"],
  },
  insecureSkipTLSVerify: true,
};

const SEARCH_TERMS = [
  "wifi",
  "network",
  "software",
  "hardware",
  "printer",
  "license",
  "eduroam",
  "login",
  "error",
  "auth",
];

export default function () {
  // Distribute distinct pre-authenticated session cookies to each VU
  const cookie = COOKIES.length > 0 ? COOKIES[(__VU - 1) % COOKIES.length] : "";
  const authHeaders = {
    "Content-Type": "application/json",
  };
  if (cookie) {
    authHeaders.Cookie = cookie;
  }

  // 1. Health, Readiness, and Metrics Probing
  if (__ITER % 5 === 0) {
    const healthRes = http.get(`${BASE_URL}/healthz`);
    const healthOk = check(healthRes, { "health status 200": (r) => r.status === 200 });
    errorRate.add(!healthOk);

    const readyRes = http.get(`${BASE_URL}/readyz`);
    const readyOk = check(readyRes, { "ready status 200": (r) => r.status === 200 });
    errorRate.add(!readyOk);

    if (METRICS_TOKEN && __VU === 1) {
      const metricsRes = http.get(`${BASE_URL}/metrics`, {
        headers: { Authorization: `Bearer ${METRICS_TOKEN}` },
      });
      check(metricsRes, { "metrics export 200": (r) => r.status === 200 });
    }
  }

  // Session resolution — 2nd most common prod call
  const sessionRes = http.get(`${BASE_URL}/api/auth/get-session`, {
    headers: authHeaders,
    tags: { name: "GET /api/auth/get-session" },
  });
  const sessionOk = check(sessionRes, { "session status 200": (r) => r.status === 200 });
  errorRate.add(!sessionOk);

  // 2. Category & Ticket Discovery / Navigation
  const categoriesRes = http.get(`${BASE_URL}/api/forum/categories`, {
    headers: authHeaders,
    tags: { name: "GET /api/forum/categories" },
  });
  const catOk = check(categoriesRes, { "categories status 200": (r) => r.status === 200 });
  errorRate.add(!catOk);

  let categories = [];
  try {
    categories = JSON.parse(categoriesRes.body).categories || [];
  } catch {}
  const activeCategory =
    categories.length > 0 ? categories[__ITER % categories.length] : { slug: "wifi" };

  // Keyset / Status / Query Ticket Search
  const searchTerm = SEARCH_TERMS[(__ITER + __VU) % SEARCH_TERMS.length];
  const searchStart = Date.now();
  const ticketsRes = http.get(
    `${BASE_URL}/api/tickets?limit=20&search=${encodeURIComponent(searchTerm)}&status=OPEN`,
    { headers: authHeaders, tags: { name: "GET /api/tickets search" } },
  );
  ticketSearchDuration.add(Date.now() - searchStart);

  const ticketsOk = check(ticketsRes, { "ticket feed status 200": (r) => r.status === 200 });
  errorRate.add(!ticketsOk);

  let tickets = [];
  try {
    tickets = JSON.parse(ticketsRes.body).tickets || [];
  } catch {}

  // Ticket detail & status history inspection
  let activeTicketId = null;
  if (tickets.length > 0) {
    const sampleTicket = tickets[__ITER % tickets.length];
    activeTicketId = sampleTicket.id;

    const detailRes = http.get(`${BASE_URL}/api/tickets/${sampleTicket.id}`, {
      headers: authHeaders,
      tags: { name: "GET /api/tickets detail" },
    });
    const detailOk = check(detailRes, { "ticket detail 200": (r) => r.status === 200 });
    errorRate.add(!detailOk);

    const historyRes = http.get(`${BASE_URL}/api/tickets/${sampleTicket.id}/status-history`, {
      headers: authHeaders,
    });
    check(historyRes, {
      "status history valid (200 or 403)": (r) => r.status === 200 || r.status === 403,
    });
  }

  // 3. Realtime Notification Ingestion & Read Operations
  const notifRes = http.get(`${BASE_URL}/api/notifications`, {
    headers: authHeaders,
    tags: { name: "GET /api/notifications" },
  });
  const notifOk = check(notifRes, { "notifications feed 200": (r) => r.status === 200 });
  errorRate.add(!notifOk);
  if (notifOk) {
    try {
      const notifData = JSON.parse(notifRes.body);
      const notifications = notifData.notifications || [];
      if (notifications.length > 0 && (__ITER + __VU) % 3 === 0) {
        const targetNotif = notifications[0];
        const readRes = http.patch(`${BASE_URL}/api/notifications/${targetNotif.id}/read`, null, {
          headers: authHeaders,
        });
        if (check(readRes, { "notification marked read 200": (r) => r.status === 200 })) {
          notificationsRead.add(1);
        }
      } else if (notifications.length > 0 && (__ITER + __VU) % 7 === 0) {
        const bulkReadRes = http.patch(`${BASE_URL}/api/notifications/read-all`, null, {
          headers: authHeaders,
        });
        if (check(bulkReadRes, { "bulk read 200": (r) => r.status === 200 })) {
          notificationsRead.add(notifications.length);
        }
      }
    } catch {}
  }

  // 4. Multi-Step Image Upload Pipeline (BIG focus)
  let uploadedImageId = null;
  const imageToUpload = (__ITER + __VU) % 2 === 0 ? smallImageBinary : mediumImageBinary;
  const shouldUploadImage = (__ITER + __VU) % 10 < 4 && imageToUpload !== null; // 40% of iterations

  if (shouldUploadImage) {
    const uploadStart = Date.now();
    const imageSize = imageToUpload.byteLength || 51200;
    const fileName = `stress-vu${__VU}-iter${__ITER}.png`;

    // Step A: Authorize Image
    const authImageRes = http.post(
      `${BASE_URL}/api/images/authorize`,
      JSON.stringify({
        fileName,
        contentType: "image/png",
        size: imageSize,
      }),
      { headers: authHeaders },
    );

    const authImageOk = check(authImageRes, {
      "image authorize 201 or 429": (r) => r.status === 201 || r.status === 429,
    });
    errorRate.add(!authImageOk);

    if (authImageRes.status === 201) {
      try {
        const authData = JSON.parse(authImageRes.body);
        if (authData.upload && authData.upload.url && authData.image && authData.image.id) {
          const s3UploadUrl = authData.upload.url;
          const imageId = authData.image.id;

          // Step B: Direct PUT to S3 / RustFS Object Storage
          const putRes = http.put(s3UploadUrl, imageToUpload, {
            headers: { "Content-Type": "image/png" },
          });

          const putOk = check(putRes, {
            "s3 direct put 200/204": (r) => r.status === 200 || r.status === 204,
          });
          errorRate.add(!putOk);

          if (putRes.status === 200 || putRes.status === 204) {
            // Step C: Complete Image Upload & Backend Sharp Processing
            const completeStart = Date.now();
            const completeRes = http.post(`${BASE_URL}/api/images/${imageId}/complete`, null, {
              headers: authHeaders,
            });
            imageCompleteDuration.add(Date.now() - completeStart);

            const completeOk = check(completeRes, {
              "image complete 200": (r) => r.status === 200,
            });
            errorRate.add(!completeOk);
            if (completeOk) {
              uploadedImageId = imageId;
              imagesUploaded.add(1);
              imageUploadDuration.add(Date.now() - uploadStart);
            }
          }
        }
      } catch {}
    }
  }

  // 5. Ticket Creation with Markdown & Image Attachments
  const shouldCreateTicket = (__ITER + __VU) % 5 === 0; // 20% of iterations
  if (shouldCreateTicket) {
    const ticketBody = uploadedImageId
      ? `Detailed issue description reported by load test VU #${__VU}.\n\nSteps to reproduce:\n1. Open network gateway.\n2. Observe diagnostic output.\n\n![Trace Screenshot](attachment://${uploadedImageId})`
      : `Automated issue report generated from virtual user #${__VU} on iteration ${__ITER}. Infrastructure logs collected.`;

    const ticketStart = Date.now();
    const createTicketRes = http.post(
      `${BASE_URL}/api/tickets`,
      JSON.stringify({
        title: `Campus Issue [VU ${__VU} / Iter ${__ITER}] - ${activeCategory.name || "Network"}`,
        body: ticketBody,
        categorySlug: activeCategory.slug || "wifi",
      }),
      { headers: authHeaders },
    );
    ticketCreateDuration.add(Date.now() - ticketStart);

    const createOk = check(createTicketRes, {
      "ticket create valid (201 or 429)": (r) => r.status === 201 || r.status === 429,
    });
    errorRate.add(!createOk);
    if (createTicketRes.status === 201) {
      ticketsCreated.add(1);
      try {
        const createdData = JSON.parse(createTicketRes.body);
        if (createdData.ticket && createdData.ticket.id) {
          activeTicketId = createdData.ticket.id;

          // Retrieve presigned download URL for attached image if attached
          if (uploadedImageId) {
            const urlRes = http.get(`${BASE_URL}/api/images/${uploadedImageId}/url`, {
              headers: authHeaders,
            });
            check(urlRes, { "attached image url 200": (r) => r.status === 200 });
          }
        }
      } catch {}
    }
  }

  // 6. Comments, Replies & Solutions
  if (activeTicketId && (__ITER + __VU) % 3 === 0) {
    const commentBody = uploadedImageId
      ? `Technician analysis and diagnostic attachment:\n\n![Patch Validation](attachment://${uploadedImageId})`
      : `Response from virtual user #${__VU} on ticket [iteration ${__ITER}]. Confirmation tested successfully.`;

    const commentRes = http.post(
      `${BASE_URL}/api/tickets/${activeTicketId}/comments`,
      JSON.stringify({ body: commentBody }),
      { headers: authHeaders },
    );

    const commentOk = check(commentRes, {
      "comment create valid (201 or 429)": (r) => r.status === 201 || r.status === 429,
    });
    errorRate.add(!commentOk);

    if (commentRes.status === 201) {
      commentsCreated.add(1);
      try {
        const commentData = JSON.parse(commentRes.body);
        // Mark solution if author or technician
        if (commentData.comment && commentData.comment.id && (__ITER + __VU) % 6 === 0) {
          const solutionRes = http.post(
            `${BASE_URL}/api/tickets/${activeTicketId}/solution`,
            JSON.stringify({ commentId: commentData.comment.id }),
            { headers: authHeaders },
          );
          if (
            check(solutionRes, {
              "solution set valid (200, 403, 409, 429)": (r) =>
                r.status === 200 || r.status === 403 || r.status === 409 || r.status === 429,
            })
          ) {
            if (solutionRes.status === 200) solutionsMarked.add(1);
          }
        }
      } catch {}
    }
  }

  // 7. Technician & Admin Triage / Status Updates
  if (activeTicketId && __VU % 5 === 0 && __ITER % 4 === 0) {
    const nextStatus = __ITER % 2 === 0 ? "IN_PROGRESS" : "OPEN";
    const statusRes = http.post(
      `${BASE_URL}/api/tickets/${activeTicketId}/status`,
      JSON.stringify({ status: nextStatus }),
      { headers: authHeaders },
    );
    check(statusRes, {
      "status update valid (200, 400, 403, 409, 429)": (r) =>
        r.status === 200 ||
        r.status === 400 ||
        r.status === 403 ||
        r.status === 409 ||
        r.status === 429,
    });
  }

  // 8. Content Reports & Moderation
  if (activeTicketId && (__ITER + __VU) % 15 === 0) {
    const reportRes = http.post(
      `${BASE_URL}/api/forum/reports`,
      JSON.stringify({
        ticketId: activeTicketId,
        reason: "SPAM",
        detail: `Automated stress verification report from VU #${__VU}`,
      }),
      { headers: authHeaders },
    );
    if (
      check(reportRes, {
        "report create valid (201, 409, 429)": (r) =>
          r.status === 201 || r.status === 409 || r.status === 429,
      })
    ) {
      if (reportRes.status === 201) reportsSubmitted.add(1);
    }
  }

  // Realistic randomized user think-time pacing (50ms - 200ms)
  sleep(0.05 + Math.random() * 0.15);
}
