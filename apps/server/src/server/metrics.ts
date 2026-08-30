import { Counter, Histogram, Gauge, Registry, collectDefaultMetrics } from "prom-client";
import type { MiddlewareHandler } from "hono";
import { getActiveNotificationStreamsCount } from "./notification-service";

export const metricsRegistry = new Registry();

// Collect standard system, process memory, and CPU metrics
collectDefaultMetrics({
  register: metricsRegistry,
  prefix: "",
});

export const httpRequestsTotal = new Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests processed",
  labelNames: ["method", "route", "status_code"],
  registers: [metricsRegistry],
});

export const httpRequestDurationSeconds = new Histogram({
  name: "http_request_duration_seconds",
  help: "Histogram of HTTP request durations in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [metricsRegistry],
});

new Gauge({
  name: "sse_active_connections",
  help: "Number of currently active Server-Sent Events (SSE) notification streams",
  registers: [metricsRegistry],
  collect() {
    this.set(getActiveNotificationStreamsCount());
  },
});

export function normalizeMetricsRoute(path: string, routePath?: string): string {
  if (routePath && routePath !== "/*" && routePath !== "*") {
    return routePath;
  }
  return path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:id");
}

export const metricsMiddleware: MiddlewareHandler = async (c, next) => {
  if (c.req.path === "/metrics") {
    return next();
  }

  const start = performance.now();
  try {
    await next();
  } finally {
    const durationSeconds = (performance.now() - start) / 1000;
    const route = normalizeMetricsRoute(c.req.path, c.req.routePath);
    const method = c.req.method;
    const statusCode = c.res.status ? c.res.status.toString() : "500";

    httpRequestsTotal.inc({ method, route, status_code: statusCode });
    httpRequestDurationSeconds.observe({ method, route, status_code: statusCode }, durationSeconds);
  }
};
