"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, Menu, User, X } from "lucide-react";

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

  return (
    <header className="sticky top-3 z-40 px-3 pt-3 sm:top-4 sm:px-6 sm:pt-4">
      <div className="mx-auto max-w-6xl">
        <div className="flex h-14 items-center justify-between gap-3 rounded-full border border-slate-200/80 bg-white/90 px-4 shadow-[0_8px_30px_rgba(16,24,40,.08)] backdrop-blur-xl sm:h-16 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white sm:h-9 sm:w-9">
              <CalendarCheck size={19} />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
              Book<span className="text-blue-600">IT</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-2 sm:flex">
            <Link
              href="/book"
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                pathname.startsWith("/book")
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              Book a service
            </Link>
            <Link
              href="/profile"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${
                pathname.startsWith("/profile")
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <User size={15} />
              {customerSignedIn
                ? customerLabel || "My profile"
                : "Customer sign in"}
            </Link>
            <Link
              href="/dashboard"
              className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Provider portal
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-blue-50 sm:hidden"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileOpen && (
          <div className="mt-2 space-y-1 rounded-3xl border border-slate-200 bg-white p-3 shadow-xl sm:hidden">
            <Link
              href="/book"
              onClick={() => setMobileOpen(false)}
              className={`block rounded-2xl px-4 py-3 text-sm font-semibold ${
                pathname.startsWith("/book")
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              Book a service
            </Link>
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ${
                pathname.startsWith("/profile")
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <User size={15} />
              {customerSignedIn
                ? customerLabel || "My profile"
                : "Customer sign in"}
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Provider portal
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
