"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  BriefcaseBusiness,
  Clock3,
  Settings,
  X,
  CalendarCheck,
  Wallet,
  ScrollText,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { useAuth } from "@/components/dashboard/auth-provider";

const navigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Bookings", href: "/dashboard/bookings", icon: CalendarDays },
  { label: "Services", href: "/dashboard/services", icon: BriefcaseBusiness },
  { label: "Availability", href: "/dashboard/availability", icon: Clock3 },
  { label: "Payments", href: "/dashboard/payments", icon: Wallet },
  { label: "Audit log", href: "/dashboard/audit", icon: ScrollText },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { provider, logout } = useAuth();

  const settingsActive = pathname.startsWith("/dashboard/settings");

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
          <Link
            href="/dashboard"
            onClick={onClose}
            className="flex items-center gap-3"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <CalendarCheck size={21} />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              BookIt
            </span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-7">
          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors ${
                    active
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={19} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-100 p-4">
          <Link
            href="/dashboard/settings"
            onClick={onClose}
            className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${
              settingsActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Settings size={19} />
            Settings
          </Link>

          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <p className="truncate text-sm font-semibold text-slate-800">
              {provider?.business_name}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">
              @{provider?.username}
            </p>
            {provider?.username && (
              <Link
                href={`/book/${provider.username}`}
                onClick={onClose}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Public booking page
                <ExternalLink size={12} />
              </Link>
            )}
            <div className="mt-3 flex items-center justify-between">
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <LogOut size={14} />
                Sign out
              </button>
              <Link
                href="/profile"
                onClick={onClose}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Customer view
              </Link>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
