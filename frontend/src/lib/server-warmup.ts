"use client";

import { useSyncExternalStore } from "react";

export type BackendWakeState = "idle" | "waking" | "ready";

let currentState: BackendWakeState = "idle";
let lastReadyAt = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function markBackendWaking() {
  if (currentState !== "waking") {
    currentState = "waking";
    notify();
  }
}

export function markBackendReady() {
  lastReadyAt = Date.now();
  if (currentState !== "ready") {
    currentState = "ready";
    notify();
  }
}

export function warmUpBackend(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (currentState === "ready" && Date.now() - lastReadyAt < 60_000) {
    return Promise.resolve();
  }
  if (inFlight) return inFlight;

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";
  const healthUrl =
    apiBase === "/api/v1"
      ? "/api/health"
      : `${apiBase.replace(/\/api\/v1\/?$/, "")}/health`;

  const slowTimer = window.setTimeout(() => {
    if (currentState !== "ready") {
      markBackendWaking();
    }
  }, 1500);

  inFlight = fetch(healthUrl, { cache: "no-store" })
    .then((res) => {
      if (res.ok) {
        markBackendReady();
      }
    })
    .catch(() => {
      markBackendWaking();
    })
    .finally(() => {
      window.clearTimeout(slowTimer);
      inFlight = null;
    });

  return inFlight;
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function useBackendWarmup(): BackendWakeState {
  return useSyncExternalStore(
    subscribe,
    () => currentState,
    () => "idle",
  );
}
