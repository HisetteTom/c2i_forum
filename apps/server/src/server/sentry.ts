import * as Sentry from "@sentry/bun";
import { env } from "@c2i_forum/env/server";
import { pool } from "@c2i_forum/db";
import type { MiddlewareHandler } from "hono";

let sentryInitialized = false;

type PgQueryInput = string | { text?: string } | null | undefined;

function extractQueryText(queryArg: PgQueryInput): string {
  if (!queryArg) return "SQL Query";
  if (queryArg instanceof Object && "text" in queryArg) {
    // SAFETY: Extracting SQL query text from pg QueryConfig object.
    const textVal = (queryArg as { text?: string }).text;
    return textVal ? String(textVal) : "SQL Query";
  }
  return String(queryArg);
}

function instrumentDatabaseQueries(): void {
  const originalQuery = pool.query.bind(pool);

  // SAFETY: Wrap pool.query to attach Sentry span timing for all database queries.
  pool.query = function (...args: Parameters<typeof originalQuery>) {
    if (!sentryInitialized) {
      return originalQuery(...args);
    }

    const queryText = extractQueryText(args[0]);
    const cleanedQuery = queryText.replace(/\s+/g, " ").trim();
    const querySummary =
      cleanedQuery.length > 80 ? `${cleanedQuery.slice(0, 77)}...` : cleanedQuery;

    return Sentry.startSpan(
      {
        op: "db.query",
        name: querySummary,
        attributes: {
          "db.system": "postgresql",
          "db.statement": cleanedQuery,
        },
      },
      () => originalQuery(...args),
    );
  } as typeof pool.query;
}

export function initSentry(): boolean {
  if (sentryInitialized) {
    return true;
  }

  if (!env.SENTRY_DSN || env.NODE_ENV === "test" || !("Bun" in globalThis)) {
    return false;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    release: "c2i_forum@1.0.0",
    environment: env.NODE_ENV,
    tracesSampleRate: 1.0,
  });

  sentryInitialized = true;
  instrumentDatabaseQueries();
  return true;
}

export function isSentryInitialized(): boolean {
  return sentryInitialized;
}

export function captureException(error: Error | string): void {
  if (sentryInitialized) {
    Sentry.captureException(error);
  }
}

export function setUser(
  user: { id: string; email?: string; username?: string; role?: string } | null,
): void {
  if (sentryInitialized) {
    Sentry.setUser(user);
  }
}

export function traceCacheGet<T>(key: string, fn: () => T): T {
  if (!sentryInitialized) return fn();
  return Sentry.startSpan(
    {
      op: "cache.get",
      name: `cache.get ${key}`,
      attributes: {
        "cache.key": [key],
      },
    },
    (span) => {
      const result = fn();
      const hit = result !== undefined && result !== null;
      span?.setAttribute("cache.hit", hit);
      return result;
    },
  );
}

export function traceCachePut<T>(key: string, fn: () => T): T {
  if (!sentryInitialized) return fn();
  return Sentry.startSpan(
    {
      op: "cache.put",
      name: `cache.put ${key}`,
      attributes: {
        "cache.key": [key],
      },
    },
    () => fn(),
  );
}

export function traceCacheInvalidate<T>(name: string, fn: () => T): T {
  if (!sentryInitialized) return fn();
  return Sentry.startSpan(
    {
      op: "cache.flush",
      name: `cache.flush ${name}`,
    },
    () => fn(),
  );
}

export const sentryTracingMiddleware: MiddlewareHandler = async (c, next) => {
  if (!sentryInitialized) {
    return next();
  }

  const routeName = c.req.routePath || c.req.path;
  const sentryTrace = c.req.header("sentry-trace");
  const baggage = c.req.header("baggage");

  return Sentry.continueTrace({ sentryTrace, baggage }, () => {
    return Sentry.startSpan(
      {
        op: "http.server",
        name: `${c.req.method} ${routeName}`,
        attributes: {
          "http.method": c.req.method,
          "http.url": c.req.url,
          "http.route": routeName,
        },
      },
      async (span) => {
        try {
          await next();
        } finally {
          if (span && c.res) {
            span.setAttribute("http.status_code", c.res.status);
          }
        }
      },
    );
  });
};
