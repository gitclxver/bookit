"use client";

import { useSyncExternalStore } from "react";
import { applyTheme } from "@/lib/theme";
import type { CustomerProfileHint } from "@/types/api";

const CUSTOMER_TOKEN_KEY = "bookit_customer_token";
const CUSTOMER_HINT_KEY = "bookit_customer_hint";
const PROVIDER_TOKEN_KEY = "bookit_access_token";
const RECENT_PROVIDERS_KEY = "bookit_recent_providers";
const BOOKING_ACCESS_KEY = "bookit_booking_access:";
const SESSION_EVENT = "bookit-customer-session-change";

function emitSessionChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
}

function subscribeSession(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SESSION_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SESSION_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function getCustomerToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getProviderToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PROVIDER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getCustomerHint(): CustomerProfileHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CUSTOMER_HINT_KEY);
    return raw ? (JSON.parse(raw) as CustomerProfileHint) : null;
  } catch {
    return null;
  }
}

function getCustomerHintRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CUSTOMER_HINT_KEY) ?? "";
  } catch {
    return "";
  }
}

function getRecentProvidersRaw(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(RECENT_PROVIDERS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function getBookingAccess(reference: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(BOOKING_ACCESS_KEY + reference);
  } catch {
    return null;
  }
}

export function saveBookingAccess(booking: {
  reference: string;
  series_reference?: string | null;
  access_token?: string | null;
}) {
  if (typeof window === "undefined" || !booking.access_token) return;
  try {
    for (const reference of [booking.reference, booking.series_reference]) {
      if (reference)
        window.sessionStorage.setItem(
          BOOKING_ACCESS_KEY + reference,
          booking.access_token,
        );
    }
  } catch {
    return;
  }
}

export function useMountedClient(): boolean {
  return useSyncExternalStore(
    subscribeSession,
    () => true,
    () => false,
  );
}

export function useCustomerToken(): string | null {
  return useSyncExternalStore(
    subscribeSession,
    getCustomerToken,
    () => null,
  );
}

export function useProviderToken(): string | null {
  return useSyncExternalStore(
    subscribeSession,
    getProviderToken,
    () => null,
  );
}

export function useCustomerHint(): CustomerProfileHint | null {
  const raw = useSyncExternalStore(
    subscribeSession,
    getCustomerHintRaw,
    () => "",
  );
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CustomerProfileHint;
  } catch {
    return null;
  }
}

export function useRecentProviders(): string[] {
  const raw = useSyncExternalStore(
    subscribeSession,
    getRecentProvidersRaw,
    () => "[]",
  );
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveCustomerSession(
  token: string,
  hint?: CustomerProfileHint | null,
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    if (hint) {
      window.localStorage.setItem(CUSTOMER_HINT_KEY, JSON.stringify(hint));
      applyTheme(hint.theme);
    }
    emitSessionChange();
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearCustomerSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    window.localStorage.removeItem(CUSTOMER_HINT_KEY);
    emitSessionChange();
  } catch {
    // Ignore
  }
}

export function getRecentProviders(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PROVIDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function rememberProvider(username: string) {
  if (typeof window === "undefined") return;
  const clean = username.trim().toLowerCase();
  if (!clean) return;
  try {
    const current = getRecentProviders().filter((item) => item !== clean);
    window.localStorage.setItem(
      RECENT_PROVIDERS_KEY,
      JSON.stringify([clean, ...current].slice(0, 5)),
    );
    emitSessionChange();
  } catch {
    // Ignore
  }
}

export function clearRecentProviders() {
  try {
    window.localStorage.removeItem(RECENT_PROVIDERS_KEY);
  } catch {
    return;
  }
  emitSessionChange();
}
