/* oxlint-disable anti-slop/no-runtime-typeof */
import type React from "react";
import { Component, useEffect, useState } from "react";
import { env } from "@c2i_forum/env/web";

const connectionString = env.VITE_TRACEWAY_CONNECTION_STRING;
const isBrowser = Boolean(globalThis.window);
const isEnabled = isBrowser && Boolean(connectionString) && process.env.NODE_ENV !== "test";

export type TelemetryAttributes = Record<string, string | number | boolean | null | undefined>;

type TracewayModule = typeof import("@tracewayapp/react");
let tracewayModule: TracewayModule | null = null;
let loadPromise: Promise<TracewayModule | null> | null = null;

async function loadTraceway(): Promise<TracewayModule | null> {
  if (!isEnabled) return null;
  if (tracewayModule) return tracewayModule;
  if (!loadPromise) {
    loadPromise = import("@tracewayapp/react")
      .then((mod) => {
        tracewayModule = mod;
        return mod;
      })
      .catch((err) => {
        loadPromise = null;
        console.warn("Failed to load Traceway telemetry:", err);
        return null;
      });
  }
  return loadPromise;
}

if (isEnabled) {
  if (isBrowser && typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => {
      void loadTraceway();
    });
  } else if (isBrowser) {
    globalThis.setTimeout(() => {
      void loadTraceway();
    }, 1000);
  }
}

export function isTelemetryInitialized(): boolean {
  return isEnabled;
}

export function captureException(error: Error | string, context?: TelemetryAttributes): void {
  if (isEnabled) {
    const err = error instanceof Error ? error : new Error(error);
    if (tracewayModule) {
      tracewayModule.captureException(err, context);
    } else {
      void loadTraceway().then((mod) => {
        mod?.captureException(err, context);
      });
    }
  }
}

export function setUser(
  user: { id: string; email?: string; username?: string; role?: string } | null,
): void {
  if (isEnabled && user) {
    if (tracewayModule) {
      tracewayModule.setAttribute("user.id", user.id);
      if (user.email) tracewayModule.setAttribute("user.email", user.email);
      if (user.role) tracewayModule.setAttribute("user.role", user.role);
      if (user.username) tracewayModule.setAttribute("user.username", user.username);
    } else {
      void loadTraceway().then((mod) => {
        if (!mod) return;
        mod.setAttribute("user.id", user.id);
        if (user.email) mod.setAttribute("user.email", user.email);
        if (user.role) mod.setAttribute("user.role", user.role);
        if (user.username) mod.setAttribute("user.username", user.username);
      });
    }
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
  const [mod, setMod] = useState<TracewayModule | null>(tracewayModule);

  useEffect(() => {
    if (!isEnabled || !connectionString || mod) return;
    let cancelled = false;

    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(() => {
        void loadTraceway().then((loaded) => {
          if (!cancelled && loaded) {
            setMod(loaded);
          }
        });
      });
      return () => {
        cancelled = true;
        if (typeof window.cancelIdleCallback === "function") {
          window.cancelIdleCallback(handle);
        }
      };
    }

    const timer = globalThis.setTimeout(() => {
      void loadTraceway().then((loaded) => {
        if (!cancelled && loaded) {
          setMod(loaded);
        }
      });
    }, 500);

    return () => {
      cancelled = true;
      globalThis.clearTimeout(timer);
    };
  }, [mod]);

  if (!isEnabled || !connectionString || !mod) {
    return <>{children}</>;
  }

  const { TracewayProvider, TracewayErrorBoundary } = mod;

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

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  // oxlint-disable-next-line anti-slop/no-unknown-parameters
  override componentDidCatch(error: unknown): void {
    captureException(error instanceof Error ? error : new Error(String(error)));
  }

  override render(): React.ReactNode {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}
