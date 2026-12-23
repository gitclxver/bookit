"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  BriefcaseBusiness,
  Clock3,
  Compass,
  Menu,
  Settings,
  X,
  Wallet,
  ScrollText,
  LogOut,
  ExternalLink,
} from "lucide-react";
import Brand from "@/components/ui/brand";
import { useAuth } from "@/components/dashboard/auth-provider";
import { useTour } from "@/components/dashboard/tour";

const navigation = [
  { label: "Home", href: "/dashboard", icon: LayoutDashboard },
  { label: "Bookings", href: "/dashboard/bookings", icon: CalendarDays },
  { label: "Services", href: "/dashboard/services", icon: BriefcaseBusiness },
  { label: "Hours", href: "/dashboard/availability", icon: Clock3 },
  { label: "Payments", href: "/dashboard/payments", icon: Wallet },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Activity", href: "/dashboard/audit", icon: ScrollText },
];

const isActive = (href: string, pathname: string) =>
  href === "/dashboard" ? pathname === href : pathname.startsWith(href);

export function BottomNav({ onMore }: { onMore: () => void }) {
  const pathname = usePathname();
  const main = navigation.slice(0, 4);
  const inMore = !main.some((item) => isActive(item.href, pathname));
  const itemClass = (active: boolean) =>
    `flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-semibold ${active ? "bg-blue-50 text-blue-600" : "text-slate-500"}`;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-slate-200 bg-surface px-2 pt-1.5 pb-[max(.375rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      {main.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href, pathname) ? "page" : undefined}
          className={itemClass(isActive(href, pathname))}
        >
          <Icon size={20} />
          {label}
        </Link>
      ))}
      <button type="button" onClick={onMore} className={itemClass(inMore)}>
        <Menu size={20} />
        More
      </button>
    </nav>
  );
}

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { provider, logout } = useAuth();
  const { start } = useTour();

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
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-slate-200 bg-surface transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between px-6">
          <Brand href="/dashboard" onClick={onClose} />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href, pathname);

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

        <div className="space-y-1 border-t border-slate-100 p-3 text-sm font-medium text-slate-600">
          {provider?.username && (
            <Link
              href={`/book/${provider.username}`}
              onClick={onClose}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
            >
              <ExternalLink size={18} />
              My booking page
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              onClose();
              start();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
          >
            <Compass size={18} />
            Take the tour
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
