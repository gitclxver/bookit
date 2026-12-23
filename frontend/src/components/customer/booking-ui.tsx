"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock3,
  KeyRound,
  MapPin,
  Repeat,
  ShieldAlert,
  Users,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useCustomerToken } from "@/lib/customer-session";
import {
  bookingStatusClass,
  clock,
  endTime,
  formatDay,
  formatDuration,
  paymentStatusClass,
  titleCase,
} from "@/lib/format";
import type { BookingTrack } from "@/types/api";

export const PANEL =
  "rounded-[28px] border border-slate-200 bg-surface p-5 shadow-[0_24px_60px_-20px_rgba(30,18,72,.14)] sm:rounded-[32px] sm:p-8";
export const PRIMARY_BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60";
export const SECONDARY_BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-slate-200 bg-surface px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-600";
export const FIELD =
  "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:bg-surface focus:ring-4 focus:ring-blue-600/10";
export const HEADING =
  "text-2xl font-semibold tracking-[-.04em] text-slate-900 sm:text-3xl";

export function StatusPills({
  booking,
}: {
  booking: { status: string; payment_status: string; pay_in_cash?: boolean };
}) {
  const cash = booking.pay_in_cash && booking.payment_status === "UNPAID";
  return (
    <span className="flex flex-wrap gap-2 text-xs font-semibold">
      <span
        className={`rounded-full px-3 py-1 ${bookingStatusClass(booking.status)}`}
      >
        {titleCase(booking.status)}
      </span>
      <span
        className={`rounded-full px-3 py-1 ${cash ? "bg-slate-100 text-blue-700" : paymentStatusClass(booking.payment_status)}`}
      >
        {cash ? "Paying cash" : titleCase(booking.payment_status)}
      </span>
    </span>
  );
}

export interface SummaryLine {
  label: string;
  value: string;
  strong?: boolean;
}

export function BookingSummary({
  eyebrow,
  service,
  provider,
  location,
  mapsUrl,
  date,
  startTime,
  duration,
  people = 1,
  sessions = [],
  lines,
  children,
}: {
  eyebrow: ReactNode;
  service: string;
  provider: string;
  location?: string | null;
  mapsUrl?: string | null;
  date: string;
  startTime: string;
  duration: number;
  people?: number;
  sessions?: { key: string; label: string; off?: boolean }[];
  lines: SummaryLine[];
  children?: ReactNode;
}) {
  return (
    <aside className="h-fit overflow-hidden rounded-[28px] bg-ink text-white shadow-[0_24px_60px_-20px_rgba(30,18,72,.45)] sm:rounded-[32px]">
      <div className="p-5 sm:p-7">
        <div className="text-xs font-semibold text-[#C9BBF5]">{eyebrow}</div>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-.04em]">
          {service}
        </h2>
        <p className="mt-1 text-sm text-[#C9BBF5]">with {provider}</p>

        <ul className="mt-6 space-y-3 text-sm">
          <li className="flex items-center gap-3">
            <CalendarDays size={17} className="shrink-0 text-[#F0B6E4]" />
            {formatDay(date)}
          </li>
          <li className="flex items-center gap-3">
            <Clock3 size={17} className="shrink-0 text-[#F0B6E4]" />
            <span>
              {clock(startTime)} to {endTime(startTime, duration)}
              <span className="text-[#C9BBF5]">
                {" "}
                ({formatDuration(duration)})
              </span>
            </span>
          </li>
          {people > 1 && (
            <li className="flex items-center gap-3">
              <Users size={17} className="shrink-0 text-[#F0B6E4]" />
              {people} people
            </li>
          )}
          {sessions.length > 0 && (
            <li className="flex gap-3">
              <Repeat size={17} className="mt-0.5 shrink-0 text-[#F0B6E4]" />
              <ul className="space-y-1">
                {sessions.map((item) => (
                  <li
                    key={item.key}
                    className={item.off ? "text-[#C9BBF5]/70 line-through" : ""}
                  >
                    {item.label}
                  </li>
                ))}
              </ul>
            </li>
          )}
          {(location || mapsUrl) && (
            <li className="flex gap-3">
              <MapPin size={17} className="mt-0.5 shrink-0 text-[#F0B6E4]" />
              <span>
                {location}
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block font-semibold text-[#F0B6E4] hover:underline"
                  >
                    Open in Google Maps
                  </a>
                )}
              </span>
            </li>
          )}
        </ul>
      </div>

      <dl className="space-y-2.5 bg-white/[.07] px-5 py-5 text-sm sm:px-7">
        {lines.map((line) => (
          <div
            key={line.label}
            className="flex items-baseline justify-between gap-4"
          >
            <dt className="text-[#C9BBF5]">{line.label}</dt>
            <dd
              className={
                line.strong
                  ? "shrink-0 text-xl font-semibold tracking-tight"
                  : "shrink-0 font-semibold"
              }
            >
              {line.value}
            </dd>
          </div>
        ))}
      </dl>
      {children && <div className="space-y-3 p-5 sm:p-7">{children}</div>}
    </aside>
  );
}

export function StaffNotice() {
  return (
    <section className={`${PANEL} text-center`}>
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blush-50 text-blue-600">
        <ShieldAlert size={24} />
      </span>
      <h1 className={`mt-5 ${HEADING}`}>This page is for customers</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
        You are signed in as a provider, so you can&apos;t open a
        customer&apos;s booking or pay for it here. You can see your own
        bookings in your dashboard.
      </p>
      <Link href="/dashboard/bookings" className={`mt-6 ${PRIMARY_BUTTON}`}>
        Go to my bookings
      </Link>
    </section>
  );
}

export function BookingAccessForm({
  reference,
  onOpen,
}: {
  reference: string;
  onOpen: (booking: BookingTrack) => void;
}) {
  const signedIn = Boolean(useCustomerToken());
  const [contact, setContact] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      onOpen(await api.openBooking(reference, contact.trim()));
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not check your details. Please try again.",
      );
      setPending(false);
    }
  }

  return (
    <section className="rounded-[28px] bg-blush-50 p-5 ring-1 ring-blush-200/40 sm:rounded-[32px] sm:p-8">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-blue-600">
        <KeyRound size={20} />
      </span>
      <h2 className={`mt-4 ${HEADING}`}>Is this your booking?</h2>
      <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">
        {signedIn
          ? "This booking isn't on the account you are signed in to. "
          : ""}
        Enter the email or phone number used to book{" "}
        <strong className="break-all">{reference}</strong>. If it was booked
        with an account, use that account&apos;s email.
      </p>
      <form
        onSubmit={submit}
        className="mt-5 flex max-w-xl flex-col gap-3 sm:flex-row"
      >
        <input
          required
          minLength={3}
          maxLength={255}
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          aria-label="Email or phone number"
          placeholder="Email or phone number"
          className="min-w-0 flex-1 rounded-full border border-slate-200 bg-surface px-5 py-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
        />
        <button type="submit" disabled={pending} className={PRIMARY_BUTTON}>
          {pending ? "Checking..." : "Open booking"}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
