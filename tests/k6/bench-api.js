// Realistic multi-user API benchmark for the prod-like bench stack.
//
// Differences from api-suite.js (why this exists):
//  - many distinct users (benchmark/.data/sessions.json) instead of one admin,
//    so per-user rate limits don't turn writes into 429s;
//  - 429 is a FAILURE here, never a pass;
//  - traffic mirrors what the SPA really calls on a dashboard visit
//    (session + categories + feed + notifications, then ticket detail, search
//    with the real `search=` param, pagination), with think time;
//  - open notification SSE streams, like real open tabs;
//  - `capacity` mode ramps arrival rate to find the knee.
//
// k6 run -e BASE_URL=https://localhost:8443 -e MODE=standard tests/k6/bench-api.js
import http from "k6/http";
import { check, group, sleep } from "k6";
import { SharedArray } from "k6/data";
import exec from "k6/execution";
import { Counter } from "k6/metrics";

const BASE = __ENV.BASE_URL || "https://localhost:8443";
const MODE = __ENV.MODE || "standard";
const SESSIONS_FILE = __ENV.SESSIONS_FILE || "../../benchmark/.data/sessions.json";

const sessions = new SharedArray("sessions", () => JSON.parse(open(SESSIONS_FILE)).sessions);
const students = sessions.filter((s) => s.role === "STUDENT");
const rateLimited = new Counter("rate_limited_429");
const streamDrops = new Counter("stream_drops");
const streamConnects = new Counter("stream_connects");

const SEARCH_TERMS = ["wifi", "eduroam", "printer", "password", "python", "vpn", "moodle", "hdmi"];
const CATEGORIES = ["wifi", "software", "hardware", "accounts"];

const readEndpoints = [
  "GET /api/auth/get-session",
  "GET /api/forum/categories",
  "GET /api/tickets feed",
  "GET /api/tickets page2",
  "GET /api/tickets search",
  "GET /api/tickets category",
  "GET /api/tickets/:id",
  "GET /api/tickets/:id/status-history",
  "GET /api/notifications",
];
const thresholds = {
  // Streams are excluded: the server currently drops SSE after Bun's 10s idle
  // timeout (tracked as stream_drops), which would otherwise mask real errors.
  "http_req_failed{kind:read}": ["rate<0.01"],
  "http_req_failed{kind:write}": ["rate<0.01"],
  rate_limited_429: ["count<1"],
  "http_req_duration{kind:read}": ["p(95)<300"],
  "http_req_duration{kind:write}": ["p(95)<500"],
};
for (const name of readEndpoints) thresholds[`http_req_duration{name:${name}}`] = ["p(95)<500"];
thresholds["http_req_duration{name:POST /api/tickets}"] = ["p(95)<800"];
thresholds["http_req_duration{name:POST /api/tickets/:id/comments}"] = ["p(95)<800"];

// Concurrent "online users" per mode. Prod today: ~1. Growth target: a busy
// campus hour. Think time ~3-8s/page => ~0.2 page loads/s per user.
const PROFILES = {
  quick: {
    users: [
      [10, "10s"],
      [20, "20s"],
      [0, "5s"],
    ],
    streams: 10,
    writesPerMin: 6,
  },
  standard: {
    users: [
      [25, "30s"],
      [100, "60s"],
      [100, "120s"],
      [0, "15s"],
    ],
    streams: 100,
    writesPerMin: 20,
  },
  peak: {
    users: [
      [100, "30s"],
      [300, "60s"],
      [300, "120s"],
      [0, "15s"],
    ],
    streams: 190,
    writesPerMin: 60,
  },
  // A whole campus online at once (exam results / outage). Needs
  // `--sessions=1000` so each VU is a distinct user + IP.
  campus: {
    users: [
      [200, "30s"],
      [1000, "90s"],
      [1000, "120s"],
      [0, "15s"],
    ],
    streams: 600,
    writesPerMin: 120,
  },
};

function scenarios() {
  if (MODE === "capacity") {
    // Open-model: page-loads/sec ramps until the server bends. Each iteration
    // = one dashboard visit (5 requests). Aborts once p95 or errors blow up.
    return {
      capacity: {
        executor: "ramping-arrival-rate",
        exec: "dashboardVisit",
        startRate: 5,
        timeUnit: "1s",
        preAllocatedVUs: 200,
        maxVUs: 1500,
        stages: [
          { target: 20, duration: "30s" },
          { target: 50, duration: "40s" },
          { target: 100, duration: "40s" },
          { target: 200, duration: "40s" },
          { target: 400, duration: "40s" },
        ],
        tags: { scenario_kind: "capacity" },
      },
    };
  }
  const p = PROFILES[MODE] || PROFILES.standard;
  return {
    browsing: {
      executor: "ramping-vus",
      exec: "browsingUser",
      startVUs: 0,
      stages: p.users.map(([target, duration]) => ({ target, duration })),
      gracefulRampDown: "10s",
    },
    writers: {
      executor: "constant-arrival-rate",
      exec: "writer",
      rate: p.writesPerMin,
      timeUnit: "1m",
      duration: p.users.reduce((s, [, d]) => s + parseInt(d, 10), 0) + "s",
      preAllocatedVUs: 10,
      maxVUs: 50,
    },
    streams: {
      executor: "constant-vus",
      exec: "notificationStream",
      vus: Math.min(p.streams, sessions.length),
      duration: p.users.reduce((s, [, d]) => s + parseInt(d, 10), 0) + "s",
    },
  };
}

export const options = {
  scenarios: scenarios(),
  thresholds:
    MODE === "capacity"
      ? {
          "http_req_duration{scenario_kind:capacity}": [
            { threshold: "p(95)<1000", abortOnFail: true, delayAbortEval: "10s" },
          ],
          http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "10s" }],
        }
      : thresholds,
  insecureSkipTLSVerify: true,
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max", "count"],
  discardResponseBodies: false,
};

// Each session gets a stable synthetic client IP (bench Caddy trusts XFF from
// private ranges), so per-IP limits behave like many real users, not one box.
// (SharedArray hands out copies, so key by email, not object identity.)
const ipByEmail = {};
for (let i = 0; i < sessions.length; i++) {
  ipByEmail[sessions[i].email] = `10.77.${Math.floor((i + 1) / 250)}.${((i + 1) % 250) + 1}`;
}
function ipFor(u) {
  return ipByEmail[u.email];
}

function userFor(pool) {
  // Stable per-VU identity (a real user keeps their session).
  return pool[(exec.vu.idInTest - 1) % pool.length];
}

function get(path, name, u, kind = "read") {
  const res = http.get(`${BASE}${path}`, {
    headers: {
      Cookie: u.cookie,
      "X-Forwarded-For": ipFor(u),
      Accept: "application/json",
      "Accept-Encoding": "gzip, zstd",
    },
    tags: { name, kind },
  });
  if (res.status === 429) rateLimited.add(1);
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
  return res;
}

export function setup() {
  const s = students[0];
  const ids = [];
  for (let page = 1; page <= 10; page++) {
    const res = http.get(`${BASE}/api/tickets?limit=50&page=${page}`, {
      headers: { Cookie: s.cookie, "X-Forwarded-For": "10.77.250.1" },
    });
    if (res.status !== 200) throw new Error(`setup: feed ${res.status} ${res.body}`);
    const body = res.json();
    for (const t of body.tickets || []) ids.push(t.id);
    if (!body.tickets || body.tickets.length < 50) break;
  }
  if (!ids.length) throw new Error("setup: no tickets found — run benchmark/seed-bench.ts");
  return { ids };
}

function loadDashboard(u) {
  group("dashboard_load", () => {
    get("/api/auth/get-session", "GET /api/auth/get-session", u);
    get("/api/forum/categories", "GET /api/forum/categories", u);
    get("/api/tickets?limit=20", "GET /api/tickets feed", u);
    get("/api/notifications", "GET /api/notifications", u);
  });
}

export function dashboardVisit(data) {
  const u = sessions[Math.floor(Math.random() * sessions.length)];
  loadDashboard(u);
  const id = data.ids[Math.floor(Math.random() * data.ids.length)];
  get(`/api/tickets/${id}`, "GET /api/tickets/:id", u);
}

export function browsingUser(data) {
  const u = userFor(sessions);
  loadDashboard(u);
  sleep(2 + Math.random() * 4);

  const r = Math.random();
  if (r < 0.25) {
    const q = SEARCH_TERMS[Math.floor(Math.random() * SEARCH_TERMS.length)];
    get(`/api/tickets?limit=20&search=${q}`, "GET /api/tickets search", u);
  } else if (r < 0.45) {
    const c = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
    get(`/api/tickets?limit=20&category=${c}`, "GET /api/tickets category", u);
  } else if (r < 0.6) {
    get(`/api/tickets?limit=20&page=2`, "GET /api/tickets page2", u);
  }
  sleep(1 + Math.random() * 3);

  // Open 1-3 tickets.
  const n = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const id = data.ids[Math.floor(Math.random() * data.ids.length)];
    group("ticket_open", () => {
      get(`/api/tickets/${id}`, "GET /api/tickets/:id", u);
      if (u.role !== "STUDENT" && Math.random() < 0.5) {
        get(`/api/tickets/${id}/status-history`, "GET /api/tickets/:id/status-history", u);
      }
    });
    sleep(3 + Math.random() * 5);
  }
}

let writerIter = 0;
export function writer(data) {
  // Rotate through students so each stays well under 10 tickets / 20 comments per 5 min.
  const u = students[(exec.scenario.iterationInTest + 7) % students.length];
  writerIter++;
  const headers = {
    Cookie: u.cookie,
    "X-Forwarded-For": ipFor(u),
    "Content-Type": "application/json",
  };
  if (exec.scenario.iterationInTest % 4 === 0) {
    const res = http.post(
      `${BASE}/api/tickets`,
      JSON.stringify({
        categorySlug: CATEGORIES[writerIter % CATEGORIES.length],
        title: `Bench ticket ${exec.vu.idInTest}-${writerIter} wifi`,
        body: `Benchmark body ${Date.now()} — eduroam drops in room B${writerIter % 40}.`,
      }),
      { headers, tags: { name: "POST /api/tickets", kind: "write" } },
    );
    if (res.status === 429) rateLimited.add(1);
    check(res, { "POST /api/tickets 201": (r) => r.status === 201 });
  } else {
    const id = data.ids[Math.floor(Math.random() * data.ids.length)];
    const res = http.post(
      `${BASE}/api/tickets/${id}/comments`,
      JSON.stringify({ body: `Bench comment ${Date.now()} — same issue here.` }),
      { headers, tags: { name: "POST /api/tickets/:id/comments", kind: "write" } },
    );
    if (res.status === 429) rateLimited.add(1);
    check(res, { "POST comment 201": (r) => r.status === 201 });
  }
}

export function notificationStream() {
  // Hold an SSE connection open like an idle dashboard tab, then reconnect.
  const u = userFor(sessions);
  const res = http.get(`${BASE}/api/notifications/stream`, {
    headers: { Cookie: u.cookie, "X-Forwarded-For": ipFor(u), Accept: "text/event-stream" },
    timeout: "25s",
    tags: { name: "SSE /api/notifications/stream", kind: "stream" },
    responseCallback: http.expectedStatuses(200, 0),
  });
  streamConnects.add(1);
  if (res.status === 429) rateLimited.add(1);
  // A healthy stream is cut by OUR 25s client timeout; anything shorter is a server drop.
  if (res.timings.duration < 24000) streamDrops.add(1);
}

export function handleSummary(data) {
  const out = {};
  if (__ENV.SUMMARY_PATH) out[__ENV.SUMMARY_PATH] = JSON.stringify(data, null, 2);
  out.stdout = "\n(full summary written to SUMMARY_PATH)\n";
  return out;
}
