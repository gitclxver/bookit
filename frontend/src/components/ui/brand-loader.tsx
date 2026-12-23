"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useBackendWarmup } from "@/lib/server-warmup";

export default function BrandLoader({ inline = false }: { inline?: boolean }) {
  const waking = useBackendWarmup() === "waking";
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-4 text-center ${inline ? "min-h-[50vh]" : "brand-loader fixed inset-0 z-[100] bg-surface"}`}
    >
      <span className="sr-only">Loading</span>
      <span
        aria-hidden
        className="brand-flash inline-flex items-center text-5xl font-extrabold tracking-[-.07em] sm:text-6xl"
      >
        <span className="text-slate-900">Book</span>
        <span className="text-blue-600">IT</span>
        <span className="ml-1.5 mt-6 h-2.5 w-2.5 rounded-full bg-blue-600 sm:mt-7 sm:h-3 sm:w-3" />
      </span>
      {waking && (
        <p className="px-4 text-sm font-medium text-slate-500">
          Waking the server, one moment.
        </p>
      )}
    </div>
  );
}

const SEEN_KEY = "bookit_seen_screens";
const FIRST_VISIT_MS = 3000;

function screenOf(pathname: string) {
  if (pathname.startsWith("/book/checkout/")) return "/book/checkout";
  if (pathname.startsWith("/book/")) return "/book/provider";
  return pathname;
}

function readSeen(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

export function FirstVisitLoader() {
  const screen = screenOf(usePathname());
  const [seen, setSeen] = useState<string[] | null>(null);
  const done = seen?.includes(screen) ?? false;

  useEffect(() => {
    if (done) return;
    const reveal = () => {
      const next = [...new Set([...readSeen(), ...(seen ?? []), screen])];
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      } catch {
      }
      setSeen(next);
    };
    const touring = document.documentElement.dataset.tour === "on";
    const wait = touring || readSeen().includes(screen) ? 0 : FIRST_VISIT_MS;
    const id = setTimeout(reveal, wait);
    return () => clearTimeout(id);
  }, [done, screen, seen]);

  return done ? null : <BrandLoader />;
}
