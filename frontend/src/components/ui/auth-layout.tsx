"use client";

import type { LucideIcon } from "lucide-react";
import PublicNav from "@/components/customer/public-nav";

export const FIELD =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none focus:border-blue-500";
export const PRIMARY =
  "inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60";

export default function AuthLayout({
  eyebrow,
  heading,
  points,
  centered = false,
  customerSignedIn,
  children,
}: {
  eyebrow: string;
  heading: string;
  points: { Icon: LucideIcon; text: string }[];
  centered?: boolean;
  customerSignedIn?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNav customerSignedIn={customerSignedIn} />
      <main className="mx-auto grid max-w-5xl px-4 py-10 sm:py-16 lg:grid-cols-[.9fr_1.1fr] lg:px-6">
        <div className="hidden rounded-l-[36px] bg-gradient-to-br from-blush-50 via-blush-100 to-blue-300 px-10 lg:block">
          <div className="mx-auto flex h-[620px] max-w-xs flex-col justify-center text-center">
            <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">
              {eyebrow}
            </p>
            <h2 className="mt-4 text-balance text-4xl font-semibold leading-[1.05] tracking-[-.055em] text-slate-900">
              {heading}
            </h2>
            <ul className="mt-8 space-y-3 text-left text-sm font-semibold text-slate-900">
              {points.map(({ Icon, text }) => (
                <li
                  key={text}
                  className="flex items-center gap-3 rounded-2xl bg-surface/70 px-4 py-3"
                >
                  <Icon size={18} className="shrink-0 text-blue-600" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div
          className={`mx-auto flex w-full max-w-lg flex-col rounded-[28px] border border-slate-200 bg-surface p-6 shadow-sm sm:p-10 lg:min-h-[620px] lg:max-w-none lg:rounded-l-none lg:rounded-r-[36px] ${centered ? "justify-center" : ""}`}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

export function AuthTitle({
  Icon,
  label,
  title,
  text,
}: {
  Icon: LucideIcon;
  label: string;
  title: string;
  text: string;
}) {
  return (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Icon size={20} />
        </span>
        <p className="text-lg font-bold text-slate-900">{label}</p>
      </div>
      <h1 className="mt-6 text-2xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">{text}</p>
    </>
  );
}

export function AuthTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="mt-6 grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-semibold">
      {options.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={`rounded-full px-3 py-2.5 transition ${
            value === id
              ? "bg-blue-600 text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      {children}
      {hint && (
        <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  );
}

export function SpamNote({
  children = "Can't find our email? Check your spam or junk folder.",
}: {
  children?: React.ReactNode;
}) {
  return <span className="mt-1.5 block text-xs text-slate-500">{children}</span>;
}

export function FormNote({
  tone,
  children,
}: {
  tone: "error" | "success";
  children: React.ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm ${
        tone === "error"
          ? "bg-red-50 text-red-700"
          : "bg-emerald-50 text-emerald-700"
      }`}
    >
      {children}
    </p>
  );
}
