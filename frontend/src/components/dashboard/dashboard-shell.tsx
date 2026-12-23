"use client";

import { useEffect, useState } from "react";
import Sidebar, { BottomNav } from "./sidebar";
import { TourProvider } from "./tour";
import Header from "./header";
import { AuthProvider, useAuth } from "./auth-provider";
import AuthScreen from "./auth-screen";
import VerifyEmailGate from "@/components/ui/verify-email-gate";
import { api } from "@/lib/api";
import BrandLoader from "@/components/ui/brand-loader";
import { warmUpBackend } from "@/lib/server-warmup";

interface DashboardShellProps {
  children: React.ReactNode;
}

function Workspace({ children }: DashboardShellProps) {
  const { ready, token, provider, refreshProvider, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    void warmUpBackend();
  }, []);

  if (!ready) {
    return <BrandLoader />;
  }

  if (!token || !provider) {
    return <AuthScreen />;
  }

  if (provider.awaiting_verification) {
    return (
      <VerifyEmailGate
        role="provider"
        email={provider.email}
        onCheck={refreshProvider}
        onChangeEmail={async (email) => {
          await api.updateMe(token, { email });
          await refreshProvider();
        }}
        onSignOut={logout}
      />
    );
  }

  return (
    <TourProvider>
      <div className="min-h-screen bg-slate-50">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="min-h-screen lg:pl-60">
          <Header />

          <main className="p-3 pb-28 sm:p-6 sm:pb-28 lg:p-8 2xl:p-10">
            {children}
          </main>
        </div>
        <BottomNav onMore={() => setSidebarOpen(true)} />
      </div>
    </TourProvider>
  );
}

export default function DashboardShell({ children }: DashboardShellProps) {
  return (
    <AuthProvider>
      <Workspace>{children}</Workspace>
    </AuthProvider>
  );
}
