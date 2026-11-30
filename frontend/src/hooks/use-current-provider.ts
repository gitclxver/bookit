"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Provider } from "@/types";
import { initialProviders } from "@/lib/mock-data";
import { useLocalStorage } from "@/hooks/use-local-storage";

const PROVIDER_KEY = "bookit_current_provider";
const PROVIDERS_KEY = "bookit_providers";

function subscribe(callback: () => void) {
  window.addEventListener("bookit-provider-change", callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener("bookit-provider-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function readProviderId(): string {
  try {
    return window.localStorage.getItem(PROVIDER_KEY) ?? initialProviders[0].id;
  } catch {
    return initialProviders[0].id;
  }
}

export function useCurrentProvider() {
  // Load the saved provider profiles.
  const [providers, , providersLoaded] = useLocalStorage<Provider[]>(
    PROVIDERS_KEY,
    initialProviders,
  );

  // Read the currently selected provider ID.
  const providerId = useSyncExternalStore(
    subscribe,
    readProviderId,
    () => initialProviders[0].id,
  );

  // Find the matching provider.
  const currentProvider =
    providers.find((provider) => provider.id === providerId) ??
    providers[0] ??
    initialProviders[0];

  // Only report readiness after the provider list has loaded.
  const isLoaded = providersLoaded && providers.length > 0;

  // Change the active provider.
  const setCurrentProvider = useCallback(
    (id: string) => {
      if (!providers.some((provider) => provider.id === id)) {
        return;
      }

      try {
        window.localStorage.setItem(PROVIDER_KEY, id);
      } catch (error) {
        console.error("Could not save current provider:", error);
      }

      // Notify components using this hook.
      window.dispatchEvent(new Event("bookit-provider-change"));
    },
    [providers],
  );

  return {
    providers,
    currentProvider,
    providerId,
    setCurrentProvider,
    isLoaded,
  };
}
