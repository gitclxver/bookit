"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Banknote,
  CalendarClock,
  CalendarPlus,
  Check,
  CreditCard,
  History,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { clock, formatWhen, money, titleCase } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import { BarList, ColumnChart } from "@/components/dashboard/charts";
import BrandLoader from "@/components/ui/brand-loader";
import type { AuditLog, Booking, Payment } from "@/types/api";

const SHOWN = 6;
const PERIODS = [3, 6, 12];
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const day = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

function readDetails(log: AuditLog): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(log.details ?? "{}");
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

function describe(
  log: AuditLog,
  booking: Booking | undefined,
  payment: Payment | undefined,
): { icon: LucideIcon; title: string; detail: string } {
  const data = readDetails(log);
  const who = booking?.customer_name || "A customer";
  const slot = booking
    ? `${booking.service_name}, ${day(booking.date)} at ${clock(booking.start_time)}`
    : "";
  const amount = money(
    text(data.amount) || payment?.amount || 0,
    payment?.currency ?? booking?.currency,
  );
  const reason = text(data.reason) ? `Reason: ${text(data.reason)}` : "";
  const note = text(data.note) ? `Note: ${text(data.note)}` : "";
  const join = (...parts: string[]) => parts.filter(Boolean).join(". ");

  switch (log.action) {
    case "BOOKING_CREATED":
      return { icon: CalendarPlus, title: `${who} booked`, detail: slot };
    case "BOOKING_STATUS_CHANGED": {
      const status = text(data.status);
      return {
        icon: status === "REJECTED" || status === "CANCELLED" ? Ban : Check,
        title: `You marked ${booking ? `${who}'s booking` : "a booking"} as ${titleCase(status).toLowerCase()}`,
        detail: slot,
      };
    }
    case "BOOKING_RESCHEDULED": {
      const from = Array.isArray(data.from) ? data.from.map(String) : [];
      const to = Array.isArray(data.to) ? data.to.map(String) : [];
      return {
        icon: CalendarClock,
        title: `${booking ? `${who}'s booking` : "A booking"} was moved`,
        detail:
          from.length === 2 && to.length === 2
            ? `From ${day(from[0])} at ${clock(from[1])} to ${day(to[0])} at ${clock(to[1])}`
            : slot,
      };
    }
    case "BOOKING_CANCELLED":
      return {
        icon: Ban,
        title: `${booking ? `${who}'s booking` : "A booking"} was cancelled`,
        detail: join(slot, reason),
      };
    case "BOOKING_EXPIRED":
      return {
        icon: Ban,
        title: `${booking ? `${who}'s booking` : "A booking"} expired`,
        detail: join(slot, "The deposit was not paid in time"),
      };
    case "PAYMENT_SUBMITTED":
      return {
        icon: CreditCard,
        title: `${who} says they paid ${amount}`,
        detail: slot,
      };
    case "CASH_CHOSEN":
      return {
        icon: Banknote,
        title: `${who} chose to pay cash`,
        detail: slot,
      };
    case "CASH_RECORDED":
      return {
        icon: Banknote,
        title: `You recorded ${amount} in cash from ${who}`,
        detail: join(slot, note),
      };
    case "PAYMENT_VERIFIED":
      return {
        icon: Check,
        title: `You verified ${amount} from ${who}`,
        detail: join(slot, note),
      };
    case "PAYMENT_REJECTED":
      return {
        icon: Ban,
        title: `You did not accept ${amount} from ${who}`,
        detail: join(slot, note),
      };
    case "PAYMENT_REFUNDED":
      return {
        icon: RotateCcw,
        title: `You refunded ${amount} to ${who}`,
        detail: join(slot, note),
      };
    default:
      return { icon: History, title: titleCase(log.action), detail: slot };
  }
}

const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

function lastMonths(count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - count + 1 + i, 1);
    return {
      key: monthKey(date),
      label: date.toLocaleDateString("en", { month: "short" }),
      name: date.toLocaleDateString("en", { month: "long", year: "numeric" }),
    };
  });
}

function Statistics({
  bookings,
  payments,
  currency,
}: {
  bookings: Booking[];
  payments: Payment[];
  currency: string;
}) {
  const [period, setPeriod] = useState(6);
  const months = lastMonths(period);
  const keys = new Set(months.map((month) => month.key));

  const inPeriod = bookings.filter((b) => keys.has(b.date.slice(0, 7)));
  const kept = inPeriod.filter(
    (b) => b.status !== "CANCELLED" && b.status !== "REJECTED",
  );
  const received = payments.flatMap((p) =>
    p.verified_at && (p.status === "VERIFIED" || p.status === "REFUNDED")
      ? [
          {
            month: monthKey(new Date(p.verified_at)),
            value: Number(p.amount) - Number(p.refunded_amount),
          },
        ]
      : [],
  );
  const receivedIn = (key: string) =>
    received
      .filter((p) => p.month === key)
      .reduce((sum, p) => sum + p.value, 0);
  const owed = kept
    .filter((b) => b.status === "CONFIRMED" || b.status === "COMPLETED")
    .reduce(
      (sum, b) =>
        sum + Math.max(0, Number(b.total_price) - Number(b.amount_paid ?? 0)),
      0,
    );
  const lost = inPeriod.length - kept.length;

  const services = new Map<string, number>();
  for (const b of kept) {
    services.set(b.service_name, (services.get(b.service_name) ?? 0) + 1);
  }

  const figures = [
    {
      label: "Money received",
      value: money(
        months.reduce((sum, month) => sum + receivedIn(month.key), 0),
        currency,
      ),
    },
    { label: "Still owed", value: money(owed, currency) },
    { label: "Bookings", value: kept.length },
    {
      label: "Cancelled or rejected",
      value: inPeriod.length
        ? `${Math.round((lost / inPeriod.length) * 100)}%`
        : "0%",
    },
  ];

  return (
    <section className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 lg:text-xl">
          Statistics
        </h2>
        <div className="flex rounded-full border border-slate-200 bg-surface p-1 text-sm font-semibold">
          {PERIODS.map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={period === count}
              onClick={() => setPeriod(count)}
              className={`rounded-full px-3.5 py-1.5 transition ${period === count ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
            >
              {count} months
            </button>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {figures.map(({ label, value }) => (
          <div key={label} className="bg-surface px-4 py-3 sm:px-6 sm:py-5">
            <dt className="text-xs text-slate-500 lg:text-sm">{label}</dt>
            <dd className="mt-1 truncate text-lg font-bold text-slate-900 sm:text-2xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <ColumnChart
          title="Money received"
          note="Verified and cash payments each month, minus refunds"
          data={months.map((month) => ({
            ...month,
            value: receivedIn(month.key),
          }))}
          format={(value) => money(value, currency)}
        />
        <ColumnChart
          title="Bookings"
          note="Appointments each month, without cancelled ones"
          data={months.map((month) => ({
            ...month,
            value: kept.filter((b) => b.date.startsWith(month.key)).length,
          }))}
        />
        <BarList
          title="Popular services"
          note="Your most booked services"
          data={[...services]
            .map(([label, value]) => ({ label, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5)}
        />
        <ColumnChart
          title="Busiest days"
          note="Bookings by day of the week"
          data={WEEKDAYS.map((name, index) => ({
            label: name.slice(0, 3),
            name,
            value: kept.filter(
              (b) =>
                (new Date(`${b.date}T12:00:00`).getDay() + 6) % 7 === index,
            ).length,
          }))}
        />
      </div>
    </section>
  );
}

export default function ActivityPage() {
  const { token, provider } = useAuth();
  const [data, setData] = useState<{
    logs: AuditLog[];
    bookings: Booking[];
    payments: Payment[];
  } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([api.auditLogs(token), api.bookings(token), api.payments(token)])
      .then(([logs, bookings, payments]) => {
        if (active) setData({ logs, bookings, payments });
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load your activity.",
        );
        setData({ logs: [], bookings: [], payments: [] });
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (!provider || data === null) {
    return <BrandLoader inline />;
  }

  const { logs, bookings, payments } = data;
  const bookingById = new Map(bookings.map((b) => [String(b.id), b]));
  const paymentById = new Map(payments.map((p) => [String(p.id), p]));

  return (
    <div className="space-y-6 sm:space-y-8">
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl lg:text-3xl">
        Activity
      </h1>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <section className="rounded-3xl border border-slate-200 bg-surface">
        <ul className="divide-y divide-slate-100">
          {(showAll ? logs : logs.slice(0, SHOWN)).map((log) => {
            const payment =
              log.entity_type === "payment"
                ? paymentById.get(log.entity_id ?? "")
                : undefined;
            const booking = payment
              ? bookingById.get(String(payment.booking_id))
              : log.entity_type === "booking"
                ? bookingById.get(log.entity_id ?? "")
                : undefined;
            const { icon: Icon, title, detail } = describe(
              log,
              booking,
              payment,
            );
            return (
              <li
                key={log.id}
                className="flex items-start gap-3.5 px-4 py-4 sm:items-center sm:px-6"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <Icon size={18} />
                </span>
                <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-6">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 sm:text-base">
                      {title}
                    </p>
                    {detail && (
                      <p className="mt-0.5 break-words text-sm text-slate-500">
                        {detail}
                      </p>
                    )}
                  </div>
                  <div className="mt-1.5 flex shrink-0 flex-wrap items-center gap-x-3 text-xs text-slate-500 sm:mt-0 sm:flex-col sm:items-end sm:gap-1">
                    <time dateTime={log.created_at}>
                      {formatWhen(log.created_at)}
                    </time>
                    {booking && (
                      <Link
                        href={`/dashboard/bookings?ref=${encodeURIComponent(booking.reference)}`}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        View booking
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
          {logs.length === 0 && (
            <li className="px-5 py-12 text-center text-sm text-slate-500">
              Bookings and payments will show up here.
            </li>
          )}
        </ul>
        {logs.length > SHOWN && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
            className="w-full rounded-b-3xl border-t border-slate-100 py-3.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
          >
            {showAll ? "Show less" : `Show all ${logs.length}`}
          </button>
        )}
      </section>

      <Statistics
        bookings={bookings}
        payments={payments}
        currency={provider.currency}
      />
    </div>
  );
}
