"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Booking, Payment } from "@/types/api";
import { api, ApiError } from "@/lib/api";
import { bookingStatusClass, clock, money, todayInputValue } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import { useTour } from "@/components/dashboard/tour";
import BookingCalendar from "@/components/dashboard/booking-calendar";
import BrandLoader from "@/components/ui/brand-loader";

const OPEN = ["PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"];

export default function DashboardPage() {
  const { token, provider } = useAuth();
  const { withDemo } = useTour();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([api.bookings(token), api.payments(token)])
      .then(([nextBookings, nextPayments]) => {
        if (!active) return;
        setBookings(nextBookings);
        setPayments(nextPayments);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load bookings.",
        );
        setBookings([]);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (!provider || bookings === null) {
    return <BrandLoader inline />;
  }

  const today = todayInputValue();
  const open = bookings.filter(
    (b) => b.date >= today && OPEN.includes(b.status),
  );
  const toConfirm = open.filter(
    (b) => b.status === "PENDING_CONFIRMATION" && !b.series_reference,
  );
  const comingUp = [...open]
    .sort((a, b) =>
      `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`),
    )
    .slice(0, 8);
  const thisMonth = new Date();
  const received = payments
    .filter((p) => {
      const at = p.verified_at ? new Date(p.verified_at) : null;
      return (
        (p.status === "VERIFIED" || p.status === "REFUNDED") &&
        at?.getMonth() === thisMonth.getMonth() &&
        at.getFullYear() === thisMonth.getFullYear()
      );
    })
    .reduce((sum, p) => sum + Number(p.amount) - Number(p.refunded_amount), 0);
  const toCheck = payments.filter((p) => p.status === "AWAITING_VERIFICATION");

  const stats = [
    { label: "Today", value: open.filter((b) => b.date === today).length },
    { label: "Upcoming", value: open.length },
    { label: "To confirm", value: toConfirm.length },
    { label: "Received this month", value: money(received, provider.currency) },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl lg:text-3xl">
        {provider.business_name}
      </h1>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-slate-200 bg-slate-200 sm:grid-cols-4">
        {stats.map(({ label, value }) => (
          <div key={label} className="bg-surface px-4 py-3 sm:px-5 sm:py-4 lg:px-7 lg:py-6">
            <dt className="text-xs text-slate-500 lg:text-sm">{label}</dt>
            <dd className="mt-0.5 truncate text-lg font-bold text-slate-900 sm:text-xl lg:mt-1 lg:text-3xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {toCheck.length > 0 && (
        <Link
          href="/dashboard/payments"
          className="flex items-center justify-between gap-3 rounded-3xl bg-amber-50 px-5 py-4 text-sm ring-1 ring-amber-200 transition hover:ring-amber-400"
        >
          <span className="min-w-0">
            <strong className="block text-slate-900">
              {toCheck.length} payment{toCheck.length === 1 ? "" : "s"} to check
            </strong>
            <span className="block text-slate-600">
              A customer says they paid. Verify it once the money arrives.
            </span>
          </span>
          <ArrowRight size={18} className="shrink-0 text-blue-600" />
        </Link>
      )}

      {toConfirm.length > 0 && (
        <Link
          href="/dashboard/bookings?show=confirm"
          className="flex items-center justify-between gap-3 rounded-3xl bg-blush-50 px-5 py-4 text-sm ring-1 ring-blush-200/40 transition hover:ring-blush-200"
        >
          <span className="min-w-0">
            <strong className="block text-slate-900">
              {toConfirm.length} booking{toConfirm.length === 1 ? "" : "s"}{" "}
              waiting for you
            </strong>
            <span className="block truncate text-slate-600">
              Next: {toConfirm[0].customer_name ?? toConfirm[0].service_name},{" "}
              {toConfirm[0].date} at {clock(toConfirm[0].start_time)}
            </span>
          </span>
          <ArrowRight size={18} className="shrink-0 text-blue-600" />
        </Link>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <BookingCalendar bookings={withDemo(bookings)} />

        <section className="hidden rounded-3xl border border-slate-200 bg-surface p-6 2xl:block">
          <h2 className="text-lg font-bold text-slate-900">Coming up</h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {comingUp.map((booking) => (
              <li key={booking.id}>
                <Link
                  href={`/dashboard/bookings?ref=${encodeURIComponent(booking.reference)}`}
                  className="group flex items-center justify-between gap-3 py-3.5"
                >
                  <span className="min-w-0">
                    <strong className="block truncate text-sm text-slate-900 group-hover:text-blue-600">
                      {booking.customer_name ?? booking.service_name}
                    </strong>
                    <span className="block truncate text-sm text-slate-500">
                      {booking.service_name}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${bookingStatusClass(booking.status)}`}
                  >
                    {new Date(`${booking.date}T12:00:00`).toLocaleDateString(
                      "en",
                      { day: "numeric", month: "short" },
                    )}
                    , {clock(booking.start_time)}
                  </span>
                </Link>
              </li>
            ))}
            {comingUp.length === 0 && (
              <li className="py-3 text-sm text-slate-500">
                No upcoming bookings yet.
              </li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
