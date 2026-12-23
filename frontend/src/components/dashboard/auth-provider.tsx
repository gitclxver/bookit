"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api } from "@/lib/api";
import { applyTheme } from "@/lib/theme";
import type { Provider } from "@/types/api";

const TOKEN_KEY = "bookit_access_token";

interface AuthContextValue {
  token: string | null;
  provider: Provider | null;
  ready: boolean;
  setSession: (token: string, provider: Provider) => void;
  refreshProvider: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(TOKEN_KEY);

    if (!saved) {
      Promise.resolve().then(() => setReady(true));
      return;
    }

    Promise.resolve()
      .then(() => {
        setToken(saved);
        return api.me(saved);
      })
      .then((next) => {
        setProvider(next);
        applyTheme(next.theme);
      })
      .catch(() => {
        window.localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setProvider(null);
      })
      .finally(() => setReady(true));
  }, []);

  const setSession = useCallback((nextToken: string, nextProvider: Provider) => {
    window.localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setProvider(nextProvider);
    applyTheme(nextProvider.theme);
  }, []);

  const refreshProvider = useCallback(async () => {
    if (!token) return;
    const next = await api.me(token);
    setProvider(next);
  }, [token]);

  const logout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setProvider(null);
  }, []);

  const value = useMemo(
    () => ({ token, provider, ready, setSession, refreshProvider, logout }),
    [token, provider, ready, setSession, refreshProvider, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
