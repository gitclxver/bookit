"use client";

import { useEffect, useState } from "react";
import Sidebar from "./sidebar";
import Header from "./header";
import { AuthProvider, useAuth } from "./auth-provider";
import AuthScreen from "./auth-screen";
import { useBackendWarmup, warmUpBackend } from "@/lib/server-warmup";

interface DashboardShellProps {
  children: React.ReactNode;
}

function Workspace({ children }: DashboardShellProps) {
  const { ready, token, provider } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const wakeState = useBackendWarmup();

  useEffect(() => {
    void warmUpBackend();
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-slate-50 px-4 text-center">
        <p className="text-sm font-medium text-slate-600">
          Loading workspace...
        </p>
        {wakeState === "waking" && (
          <p className="text-xs text-blue-600">
            Waking server in the background — hang tight a moment.
          </p>
        )}
      </div>
    );
  }

  if (!token || !provider) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="min-h-screen lg:pl-64">
        <Header onMenuClick={() => setSidebarOpen(true)} />

        <main className="mx-auto max-w-[1600px] p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}

export default function DashboardShell({ children }: DashboardShellProps) {
  return (
    <AuthProvider>
      <Workspace>{children}</Workspace>
    </AuthProvider>
  );
}
