import app from "./server/app";
import { db, pool } from "@c2i_forum/db";
import { sql } from "drizzle-orm";
import "./server/routes/images";
import "./server/routes/system";
import "./server/routes/notifications";
import { closeAllNotificationStreams } from "./server/notification-streams";
import "./server/routes/categories";
import "./server/routes/reports";
import "./server/routes/moderation";
import "./server/routes/report-resolution";
import "./server/routes/tickets/create";
import "./server/routes/tickets/comments-create";
import "./server/routes/tickets/comments-mutations";
import "./server/routes/tickets/status";
import "./server/routes/tickets/triage";
import "./server/routes/tickets/solution";
import "./server/routes/tickets/read";

import { createRoute, z } from "@hono/zod-openapi";
import { env } from "@c2i_forum/env/server";
import { metricsRegistry } from "./server/metrics";

let isShuttingDown = false;

app.use("*", async (c, next) => {
  if (isShuttingDown && c.req.path !== "/healthz") {
    return c.json(
      { error: { code: "SERVICE_SHUTTING_DOWN", message: "Server is shutting down" } },
      503,
    );
  }
  await next();
});

const rootRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["System"],
  summary: "Root health check",
  responses: {
    200: { description: "Returns OK" },
  },
});

const healthRoute = createRoute({
  method: "get",
  path: "/healthz",
  tags: ["System"],
  summary: "Liveness probe",
  responses: {
    200: {
      description: "Service health status",
      content: { "application/json": { schema: z.object({ status: z.string() }) } },
    },
  },
});

const readyRoute = createRoute({
  method: "get",
  path: "/readyz",
  tags: ["System"],
  summary: "Readiness probe",
  responses: {
    200: {
      description: "Database readiness status",
      content: { "application/json": { schema: z.object({ status: z.string() }) } },
    },
    503: {
      description: "Database not ready",
      content: { "application/json": { schema: z.object({ status: z.string() }) } },
    },
  },
});

const metricsRoute = createRoute({
  method: "get",
  path: "/metrics",
  tags: ["System"],
  summary: "Prometheus metrics export",
  responses: {
    200: {
      description: "Prometheus metrics exposition format",
    },
    401: {
      description: "Unauthorized - Invalid or missing metrics authentication token",
    },
  },
});

app.openapi(rootRoute, (c) => c.text("OK"));
app.openapi(healthRoute, (c) => c.json({ status: "ok" }));
app.openapi(metricsRoute, async (c) => {
  if (env.METRICS_AUTH_TOKEN) {
    const authHeader = c.req.header("Authorization");
    const expectedHeader = `Bearer ${env.METRICS_AUTH_TOKEN}`;
    if (!authHeader || authHeader !== expectedHeader) {
      return c.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Invalid or missing metrics authentication token",
          },
        },
        401,
      );
    }
  }

  const metrics = await metricsRegistry.metrics();
  return c.text(metrics, 200, {
    "Content-Type": metricsRegistry.contentType,
  });
});

// Warm up database connection pool asynchronously on server startup
void db
  .execute(sql`SELECT 1`)
  .then(() => {
    lastDbCheckTime = Date.now();
    lastDbCheckSuccess = true;
  })
  .catch((err) => {
    console.error("Database pool warmup failed:", err);
  });

let lastDbCheckTime = 0;
let lastDbCheckSuccess = true;
const DB_CACHE_TTL_MS = 5000;

app.openapi(readyRoute, async (c) => {
  if (isShuttingDown) {
    return c.json({ status: "shutting_down" }, 503);
  }

  const now = Date.now();
  if (now - lastDbCheckTime < DB_CACHE_TTL_MS) {
    return c.json(
      { status: lastDbCheckSuccess ? "ready" : "not_ready" },
      lastDbCheckSuccess ? 200 : 503,
    );
  }

  try {
    await db.execute(sql`select 1`);
    lastDbCheckTime = now;
    lastDbCheckSuccess = true;
    return c.json({ status: "ready" });
  } catch {
    lastDbCheckTime = now;
    lastDbCheckSuccess = false;
    return c.json({ status: "not_ready" }, 503);
  }
});

export async function gracefulShutdown(): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  closeAllNotificationStreams();

  await pool.end().catch(() => undefined);
}

export function isServerShuttingDown(): boolean {
  return isShuttingDown;
}

const handleSignal = (signal: string) => {
  console.log(`Received ${signal}, initiating graceful shutdown...`);
  void gracefulShutdown().then(() => {
    process.exit(0);
  });
};

process.on("SIGINT", () => handleSignal("SIGINT"));
process.on("SIGTERM", () => handleSignal("SIGTERM"));

export default app;
