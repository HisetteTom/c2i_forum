import { useSyncExternalStore } from "react";
import { env } from "@c2i_forum/env/web";

export interface TelemetryState {
  isOnline: boolean;
  dbConnected: boolean;
  latencyMs: number | null;
  logs: string[];
}

type TelemetryListener = (state: TelemetryState) => void;

let currentState: TelemetryState = {
  isOnline: true,
  dbConnected: true,
  latencyMs: 12,
  logs: [
    `[${new Date().toLocaleTimeString("fr-FR", { hour12: false })}] SYS_INIT: TELEMETRY_ACTIVE`,
    `[${new Date().toLocaleTimeString("fr-FR", { hour12: false })}] AUTH_GATE: READY`,
  ],
};

const listeners = new Set<TelemetryListener>();

function notify() {
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function logTelemetry(message: string) {
  const timestamp = new Date().toLocaleTimeString("fr-FR", { hour12: false });
  const entry = `[${timestamp}] ${message}`;
  currentState = {
    ...currentState,
    logs: [entry, ...currentState.logs.slice(0, 19)],
  };
  notify();
}

export async function pingServerHealth() {
  const start = performance.now();
  try {
    const url = new URL("/readyz", env.VITE_SERVER_URL);
    const res = await fetch(url.toString(), {
      credentials: "include",
      signal: AbortSignal.timeout(3000),
    });
    const elapsed = Math.round(performance.now() - start);

    if (res.ok) {
      const data = (await res.json()) as { status?: string };
      const dbConnected = data.status === "ready";
      currentState = {
        ...currentState,
        isOnline: true,
        dbConnected,
        latencyMs: elapsed,
      };
    } else {
      currentState = {
        ...currentState,
        isOnline: false,
        dbConnected: false,
        latencyMs: null,
      };
    }
  } catch {
    currentState = {
      ...currentState,
      isOnline: false,
      dbConnected: false,
      latencyMs: null,
    };
  }
  notify();
}

function subscribe(listener: TelemetryListener) {
  listeners.add(listener);
  void pingServerHealth();
  const interval = setInterval(pingServerHealth, 10000);

  return () => {
    listeners.delete(listener);
    clearInterval(interval);
  };
}

function getSnapshot() {
  return currentState;
}

export function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
