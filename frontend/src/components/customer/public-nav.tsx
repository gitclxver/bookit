"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, User, X } from "lucide-react";
import Brand from "@/components/ui/brand";
import ThemeToggle from "@/components/ui/theme-toggle";

interface PublicNavProps {
  customerSignedIn?: boolean;
  customerLabel?: string | null;
}

export default function PublicNav({
  customerSignedIn = false,
  customerLabel,
}: PublicNavProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);

  const links = [
    { href: "/book", label: "Book a service", icon: null },
    {
      href: "/profile",
      label: customerSignedIn
        ? customerLabel || "My profile"
        : "Customer sign in",
      icon: <User size={15} className="shrink-0" />,
    },
  ];
  const linkClass = (href: string) =>
    pathname.startsWith(href)
      ? "bg-slate-100 text-blue-600"
      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900";

  return (
    <header className="sticky top-3 z-40 px-3 pt-3 sm:top-5 sm:px-4 sm:pt-5">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-surface/80 bg-surface/90 px-4 py-2.5 shadow-[0_8px_35px_rgba(30,18,72,.08)] backdrop-blur-xl sm:px-7 sm:py-3">
        <Brand />

        <div className="ml-auto hidden items-center gap-2 md:flex">
          {links.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold transition ${linkClass(href)}`}
            >
              {icon}
              <span className="max-w-40 truncate">{label}</span>
            </Link>
          ))}
          <Link
            href="/dashboard"
            className="group inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-white transition duration-300 hover:bg-blue-600"
          >
            Provider portal
            <ArrowRight
              size={16}
              strokeWidth={1.75}
              className="transition-transform duration-300 group-hover:translate-x-0.5"
            />
          </Link>
        </div>

        <ThemeToggle className="ml-auto md:ml-0" />
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation"
          aria-expanded={mobileOpen}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-slate-700 transition hover:bg-slate-100 md:hidden"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </nav>

      {mobileOpen && (
        <div className="absolute inset-x-3 top-full mt-2 space-y-1 rounded-3xl border border-slate-100 bg-surface p-4 shadow-xl md:hidden">
          {links.map(({ href, label, icon }) => (
            <Link
              key={href}
              href={href}
              onClick={close}
              className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${linkClass(href)}`}
            >
              {icon}
              <span className="truncate">{label}</span>
            </Link>
          ))}
          <Link
            href="/dashboard"
            onClick={close}
            className="mt-2 flex items-center justify-center rounded-full bg-ink px-6 py-3.5 text-sm font-semibold text-white hover:bg-blue-600"
          >
            Provider portal
          </Link>
        </div>
      )}
    </header>
  );
}
