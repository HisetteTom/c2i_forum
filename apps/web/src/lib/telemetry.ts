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

let logCounter = 0;
let state: TelemetryState = {
  isOnline: true,
  dbConnected: true,
  latencyMs: 12,
  logs: [
    {
      id: "log-1",
      text: `[${new Date().toLocaleTimeString("fr-FR", { hour12: false })}] SYS_INIT: TELEMETRY_ACTIVE`,
    },
  ],
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function logTelemetry(message: string) {
  logCounter += 1;
  const time = new Date().toLocaleTimeString("fr-FR", { hour12: false });
  state = {
    ...state,
    logs: [{ id: `log-${logCounter}`, text: `[${time}] ${message}` }, ...state.logs.slice(0, 19)],
  };
  emit();
}

async function ping() {
  if ("document" in globalThis && globalThis.document.hidden) return;
  const start = performance.now();
  try {
    const res = await fetch(new URL("/readyz", env.VITE_SERVER_URL).toString(), {
      credentials: "include",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      state = {
        ...state,
        isOnline: false,
        dbConnected: false,
        latencyMs: Math.round(performance.now() - start),
      };
    } else {
      // SAFETY: The /readyz endpoint returns a JSON payload with an optional status field.
      const data = (await res.json()) as { status?: string };
      state = {
        ...state,
        isOnline: true,
        dbConnected: data?.status === "ready",
        latencyMs: Math.round(performance.now() - start),
      };
    }
  } catch {
    state = { ...state, isOnline: false, dbConnected: false, latencyMs: null };
  }
  emit();
}

export function subscribeTelemetry(listener: () => void) {
  listeners.add(listener);
  let timer: ReturnType<typeof setInterval> | null = null;
  if (listeners.size === 1) {
    void ping();
    timer = setInterval(ping, 60000);
  }
  return () => {
    listeners.delete(listener);
    if (timer) clearInterval(timer);
  };
}

export function getTelemetrySnapshot(): TelemetryState {
  return state;
}

export function useTelemetry(): TelemetryState {
  return useSyncExternalStore(subscribeTelemetry, getTelemetrySnapshot, getTelemetrySnapshot);
}
