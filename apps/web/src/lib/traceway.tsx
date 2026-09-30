import type React from "react";
import {
  TracewayProvider,
  TracewayErrorBoundary,
  captureException as tracewayCaptureException,
  setAttribute,
} from "@tracewayapp/react";
import { env } from "@c2i_forum/env/web";

const connectionString = env.VITE_TRACEWAY_CONNECTION_STRING;
const isBrowser = Boolean(globalThis.window);
const isEnabled = isBrowser && Boolean(connectionString) && process.env.NODE_ENV !== "test";

export type TelemetryAttributes = Record<string, string | number | boolean | null | undefined>;

export function isTelemetryInitialized(): boolean {
  return isEnabled;
}

export function captureException(error: Error | string, context?: TelemetryAttributes): void {
  if (isEnabled) {
    const err = error instanceof Error ? error : new Error(error);
    tracewayCaptureException(err, context);
  }
}

export function setUser(
  user: { id: string; email?: string; username?: string; role?: string } | null,
): void {
  if (isEnabled && user) {
    setAttribute("user.id", user.id);
    if (user.email) setAttribute("user.email", user.email);
    if (user.role) setAttribute("user.role", user.role);
    if (user.username) setAttribute("user.username", user.username);
  }
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters
export function reactErrorHandler(): (error: unknown) => void {
  // oxlint-disable-next-line anti-slop/no-unknown-parameters
  return (error: unknown) => {
    if (error) {
      captureException(error instanceof Error ? error : new Error(String(error)));
    }
  };
}

export interface TelemetryProviderProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function TelemetryProvider({ children, fallback }: TelemetryProviderProps) {
  if (!isEnabled || !connectionString) {
    return <>{children}</>;
  }

  return (
    <TracewayProvider connectionString={connectionString}>
      {fallback ? (
        <TracewayErrorBoundary fallback={fallback}>{children}</TracewayErrorBoundary>
      ) : (
        children
      )}
    </TracewayProvider>
  );
}

export { TracewayErrorBoundary as ErrorBoundary };
