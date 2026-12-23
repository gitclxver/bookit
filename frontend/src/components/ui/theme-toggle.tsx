"use client";

import type { MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { api } from "@/lib/api";
import { getCustomerToken, getProviderToken } from "@/lib/customer-session";
import { useTheme, warpTheme } from "@/lib/theme";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const onDashboard = usePathname().startsWith("/dashboard");
  const dark = useTheme() === "dark";

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const theme = dark ? "light" : "dark";
    warpTheme(theme, event.currentTarget);
    const customer = getCustomerToken();
    const provider = getProviderToken();
    if (provider && (onDashboard || !customer))
      api.updateMe(provider, { theme }).catch(() => null);
    else if (customer) api.updateCustomer(customer, { theme }).catch(() => null);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-700 transition hover:bg-slate-100 ${className}`}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
