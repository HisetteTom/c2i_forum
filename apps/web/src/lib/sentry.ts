import * as Sentry from "@sentry/react";
import { env } from "@c2i_forum/env/web";

let sentryInitialized = false;

type TanStackRouterInstance = Parameters<typeof Sentry.tanstackRouterBrowserTracingIntegration>[0];

export function initSentry(router?: TanStackRouterInstance): boolean {
  if (sentryInitialized) {
    return true;
  }

  const isTest = import.meta.env.MODE === "test";

  // Allow initialization in development and production (skip only during automated tests)
  if (!env.VITE_SENTRY_DSN || !("window" in globalThis) || isTest) {
    return false;
  }

  const tracingIntegration = router
    ? Sentry.tanstackRouterBrowserTracingIntegration(router, {
        enableLongAnimationFrame: true,
        enableInp: true,
        traceFetch: true,
        traceXHR: true,
      })
    : Sentry.browserTracingIntegration({
        enableLongAnimationFrame: true,
        enableInp: true,
        traceFetch: true,
        traceXHR: true,
      });

  Sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    tunnel: new URL("/api/sentry-tunnel", env.VITE_SERVER_URL).toString(),
    release: "c2i_forum@1.0.0",
    environment: import.meta.env.MODE || "development",
    sendDefaultPii: true,
    debug: Boolean(import.meta.env.DEV),
    integrations: [
      tracingIntegration,
      Sentry.replayIntegration({
        maskAllText: false,
        blockAllMedia: false,
      }),
    ],
    tracesSampleRate: import.meta.env.PROD ? 0.2 : 1.0,
    tracePropagationTargets: ["localhost:3000", "localhost:3001", "127.0.0.1:3000", /^\//],
    replaysSessionSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
    replaysOnErrorSampleRate: 1.0,
  });

  sentryInitialized = true;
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

export const reactErrorHandler = Sentry.reactErrorHandler;
export const ErrorBoundary = Sentry.ErrorBoundary;

export function instrumentRouter(_router?: TanStackRouterInstance): void {
  // TanStack Router tracing is now handled directly via tanstackRouterBrowserTracingIntegration in initSentry
}
