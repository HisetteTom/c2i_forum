import { useSyncExternalStore } from "react";
import { env } from "@c2i_forum/env/web";

export interface TelemetryLogEntry {
  id: string;
  text: string;
}

export interface TelemetryState {
  isOnline: boolean;
  dbConnected: boolean;
  latencyMs: number | null;
  logs: TelemetryLogEntry[];
}

type TelemetryListener = (state: TelemetryState) => void;

let logCounter = 0;

function createLogEntry(message: string): TelemetryLogEntry {
  logCounter += 1;
  const timestamp = new Date().toLocaleTimeString("fr-FR", { hour12: false });
  return {
    id: `log-${logCounter}`,
    text: `[${timestamp}] ${message}`,
  };
}

let currentState: TelemetryState = {
  isOnline: true,
  dbConnected: true,
  latencyMs: 12,
  logs: [createLogEntry("SYS_INIT: TELEMETRY_ACTIVE"), createLogEntry("AUTH_GATE: READY")],
};

const listeners = new Set<TelemetryListener>();
let globalInterval: ReturnType<typeof setInterval> | null = null;

function notify() {
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function logTelemetry(message: string) {
  const entry = createLogEntry(message);
  currentState = {
    ...currentState,
    logs: [entry, ...currentState.logs.slice(0, 19)],
  };
  notify();
}

export async function pingServerHealth() {
  if (typeof document !== "undefined" && document.hidden) {
    return;
  }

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

function handleVisibilityChange() {
  if (typeof document !== "undefined" && !document.hidden && listeners.size > 0) {
    void pingServerHealth();
  }
}

function subscribe(listener: TelemetryListener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    void pingServerHealth();
    globalInterval = setInterval(pingServerHealth, 60000);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (globalInterval) {
        clearInterval(globalInterval);
        globalInterval = null;
      }
    }
  };
}

function getSnapshot() {
  return currentState;
}

export function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
