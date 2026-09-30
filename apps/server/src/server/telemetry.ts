import {
  trace,
  metrics,
  SpanStatusCode,
  SpanKind,
  context,
  propagation,
  type Span,
} from "@opentelemetry/api";
import { NodeSDK, metrics as sdkMetrics } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
const { PeriodicExportingMetricReader } = sdkMetrics;
import { resourceFromAttributes } from "@opentelemetry/resources";
import { env } from "@c2i_forum/env/server";
import { getActiveNotificationStreamsCount } from "./notification-service";
import type { MiddlewareHandler } from "hono";

let sdk: NodeSDK | null = null;
let telemetryInitialized = false;

export const tracer = trace.getTracer("c2i_forum");
export const meter = metrics.getMeter("c2i_forum");

// Register active user gauge for real-time concurrency metrics
meter
  .createObservableGauge("c2i_forum.active_users", {
    description: "Number of active authenticated SSE connections at all times",
    unit: "users",
  })
  .addCallback((result) => {
    result.observe(getActiveNotificationStreamsCount());
  });

export function initTelemetry(): boolean {
  if (telemetryInitialized) {
    return true;
  }

  if (!env.TRACEWAY_URL || env.NODE_ENV === "test" || !("Bun" in globalThis)) {
    return false;
  }

  const base = `${env.TRACEWAY_URL.replace(/\/+$/, "")}/api/otel`;
  const headers: Record<string, string> = {};
  if (env.TRACEWAY_BACKEND_TOKEN) {
    headers.Authorization = `Bearer ${env.TRACEWAY_BACKEND_TOKEN}`;
  }

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": env.OTEL_SERVICE_NAME || "c2i-forum-server",
      "service.version": "1.0.0",
    }),
    traceExporter: new OTLPTraceExporter({
      url: `${base}/v1/traces`,
      headers,
    }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${base}/v1/metrics`,
          headers,
        }),
        exportIntervalMillis: 10_000,
      }),
    ],
  });

  sdk.start();
  telemetryInitialized = true;
  return true;
}

export function isTelemetryInitialized(): boolean {
  return telemetryInitialized;
}

export function captureException(error: Error | string, span?: Span): void {
  const activeSpan = span ?? trace.getActiveSpan();
  const err = error instanceof Error ? error : new Error(String(error));

  if (activeSpan) {
    activeSpan.recordException(err);
    activeSpan.setStatus({
      code: SpanStatusCode.ERROR,
      message: err.message,
    });
  }
}

export function setUser(
  user: { id: string; email?: string; username?: string; role?: string } | null,
): void {
  const activeSpan = trace.getActiveSpan();
  if (activeSpan && user) {
    activeSpan.setAttribute("user.id", user.id);
    if (user.email) activeSpan.setAttribute("user.email", user.email);
    if (user.role) activeSpan.setAttribute("user.role", user.role);
    if (user.username) activeSpan.setAttribute("user.username", user.username);
  }
}

export function traceCacheGet<T>(key: string, fn: () => T): T {
  return tracer.startActiveSpan(
    `cache.get ${key}`,
    {
      kind: SpanKind.INTERNAL,
      attributes: { "cache.key": key },
    },
    (span) => {
      try {
        const result = fn();
        const hit = result !== undefined && result !== null;
        span.setAttribute("cache.hit", hit);
        return result;
      } finally {
        span.end();
      }
    },
  );
}

export function traceCachePut<T>(key: string, fn: () => T): T {
  return tracer.startActiveSpan(
    `cache.put ${key}`,
    {
      kind: SpanKind.INTERNAL,
      attributes: { "cache.key": key },
    },
    (span) => {
      try {
        return fn();
      } finally {
        span.end();
      }
    },
  );
}

export function traceCacheInvalidate<T>(name: string, fn: () => T): T {
  return tracer.startActiveSpan(
    `cache.flush ${name}`,
    {
      kind: SpanKind.INTERNAL,
      attributes: { "cache.name": name },
    },
    (span) => {
      try {
        return fn();
      } finally {
        span.end();
      }
    },
  );
}

export function normalizeMetricsRoute(path: string, routePath?: string): string {
  if (routePath && routePath !== "/*" && routePath !== "*") {
    return routePath;
  }
  return path
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ":id")
    .replace(/\/\d+(?=\/|$)/g, "/:id");
}

export const telemetryMiddleware: MiddlewareHandler = async (c, next) => {
  const method = c.req.method;
  const route = normalizeMetricsRoute(c.req.path, c.req.routePath);

  // Extract W3C distributed trace context if sent from client
  const incomingHeaders: Record<string, string> = {};
  c.req.raw.headers.forEach((value, key) => {
    incomingHeaders[key] = value;
  });
  const parentContext = propagation.extract(context.active(), incomingHeaders);

  return context.with(parentContext, async () => {
    return tracer.startActiveSpan(
      `${method} ${route}`,
      {
        kind: SpanKind.SERVER,
        attributes: {
          "http.method": method,
          "http.target": c.req.path,
          "http.route": route,
          "http.user_agent": c.req.header("user-agent") ?? "",
        },
      },
      async (span) => {
        try {
          await next();
          const status = c.res.status || 200;
          span.setAttribute("http.status_code", status);
          if (status >= 500) {
            span.setStatus({
              code: SpanStatusCode.ERROR,
              message: `HTTP ${status}`,
            });
          } else {
            span.setStatus({ code: SpanStatusCode.OK });
          }
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          span.recordException(err);
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: err.message,
          });
          span.setAttribute("http.status_code", 500);
          throw error;
        } finally {
          span.end();
        }
      },
    );
  });
};
