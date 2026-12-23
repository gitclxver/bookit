"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarPlus, Search } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useProviderToken } from "@/lib/customer-session";
import { clock, formatDay, money } from "@/lib/format";
import BrandLoader from "@/components/ui/brand-loader";
import CopyButton from "@/components/ui/copy-button";
import ProviderSearch from "@/components/customer/provider-search";
import PaymentSubmitCard, {
  canPay,
  MethodList,
} from "@/components/customer/payment-submit-card";
import {
  BookingAccessForm,
  BookingSummary,
  HEADING,
  PANEL,
  PRIMARY_BUTTON,
  StaffNotice,
  StatusPills,
} from "@/components/customer/booking-ui";
import type { BookingTrack, PaymentMethodPublic } from "@/types/api";

const message = (caught: unknown, fallback: string) =>
  caught instanceof ApiError ? caught.message : fallback;

export default function TrackBooking({
  initialReference = "",
  heading = "Track your booking",
}: {
  initialReference?: string;
  heading?: string;
}) {
  const providerToken = useProviderToken();
  const start = initialReference.trim().toUpperCase();
  const [input, setInput] = useState(start);
  const [booking, setBooking] = useState<BookingTrack | null>(null);
  const [locked, setLocked] = useState("");
  const [methods, setMethods] = useState<PaymentMethodPublic[] | null>(null);
  const [pending, setPending] = useState(Boolean(start));
  const [error, setError] = useState("");

  const show = useCallback(async (found: BookingTrack) => {
    setBooking(found);
    setLocked("");
    setMethods(null);
    setPending(false);
    if (!found.provider_username) return setMethods([]);
    setMethods(
      await api.publicPaymentMethods(found.provider_username).catch(() => []),
    );
  }, []);

  const lookup = useCallback(
    async (reference: string) => {
      try {
        await show(await api.trackBooking(reference));
      } catch (caught) {
        setBooking(null);
        setPending(false);
        if (caught instanceof ApiError && caught.status === 403)
          setLocked(reference);
        else setError(message(caught, "Could not look up that booking."));
      }
    },
    [show],
  );

  useEffect(() => {
    if (!start || providerToken) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void lookup(start);
    });
    return () => {
      active = false;
    };
  }, [start, providerToken, lookup]);

  if (providerToken) return <StaffNotice />;

  return (
    <div className="space-y-6">
      <section className={PANEL}>
        <h2 className={HEADING}>{heading}</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
          Enter your booking reference to see its status, add it to your
          calendar or pay.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const reference = input.trim().toUpperCase();
            if (!reference) return;
            setError("");
            setLocked("");
            setBooking(null);
            setPending(true);
            void lookup(reference);
          }}
          className="mt-6 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-5 top-1/2 -translate-y-1/2 text-blue-600"
            />
            <input
              required
              value={input}
              onChange={(event) => setInput(event.target.value)}
              aria-label="Booking reference"
              placeholder="BK-8F29A1B3C4"
              autoComplete="off"
              spellCheck={false}
              className="h-14 w-full rounded-full border border-slate-200 bg-surface pl-12 pr-5 text-sm uppercase text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className={`h-14 px-7 ${PRIMARY_BUTTON}`}
          >
            {pending ? "Looking..." : "Find booking"}
          </button>
        </form>
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
      </section>

      {pending && <BrandLoader inline />}
      {locked && (
        <BookingAccessForm key={locked} reference={locked} onOpen={show} />
      )}
      {booking && (
        <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_.8fr]">
          <section className={PANEL}>
            <StatusPills booking={booking} />
            <h3 className={`mt-4 ${HEADING}`}>
              {canPay(booking, methods ?? undefined)
                ? "How would you like to pay?"
                : booking.series_reference
                  ? "Part of a plan"
                  : "Nothing to pay right now"}
            </h3>
            <div className="mt-5">
              {canPay(booking, methods ?? undefined) ? (
                methods ? (
                  <PaymentSubmitCard
                    key={booking.reference}
                    booking={booking}
                    methods={methods}
                    onChange={() => void lookup(booking.reference)}
                  />
                ) : (
                  <BrandLoader inline />
                )
              ) : (
                <p className="text-sm leading-6 text-slate-500">
                  {booking.series_reference
                    ? `This session is paid for together with ${booking.series_reference}.`
                    : "We'll show payment options here if there is something left to pay."}
                </p>
              )}
            </div>
          </section>

          <TrackSummary booking={booking} />
        </div>
      )}

      <ProviderPayments />
    </div>
  );
}

function TrackSummary({ booking }: { booking: BookingTrack }) {
  return (
    <BookingSummary
      eyebrow={
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm">{booking.reference}</span>
          <CopyButton value={booking.reference} />
        </span>
      }
      service={booking.service_name}
      provider={booking.provider_name}
      date={booking.date}
      startTime={booking.start_time}
      duration={booking.duration_minutes}
      people={booking.people}
      sessions={booking.sessions?.map((item) => ({
        key: item.reference,
        label: `${formatDay(item.date)} at ${clock(item.start_time)}`,
        off: ["CANCELLED", "REJECTED"].includes(item.status),
      }))}
      lines={[
        ...(Number(booking.deposit_required) > 0
          ? [
              {
                label: "Deposit",
                value: money(booking.deposit_required, booking.currency),
              },
            ]
          : []),
        {
          label: "Total",
          value: booking.series_reference
            ? `In ${booking.series_reference}`
            : money(booking.total_price, booking.currency),
          strong: !booking.series_reference,
        },
      ]}
    >
      <a
        href={api.bookingCalendarUrl(booking)}
        download={`${booking.reference}.ics`}
        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
      >
        <CalendarPlus size={16} />
        Add to calendar
      </a>
      <Link
        href={`/book/checkout/${encodeURIComponent(booking.reference)}`}
        className="flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 px-5 text-sm font-semibold transition hover:bg-white/10"
      >
        Open full booking
        <ArrowRight size={16} />
      </Link>
    </BookingSummary>
  );
}

function ProviderPayments() {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    username: string;
    methods: PaymentMethodPublic[];
  } | null>(null);

  async function load(username: string) {
    setValue(username);
    setPending(true);
    setError("");
    try {
      await api.publicProvider(username);
      setResult({ username, methods: await api.publicPaymentMethods(username) });
    } catch (caught) {
      setResult(null);
      setError(message(caught, "Could not load their payment details."));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-[28px] bg-blush-50 p-5 ring-1 ring-blush-200/40 sm:rounded-[32px] sm:p-8">
      <h2 className={HEADING}>Need a provider&apos;s payment details?</h2>
      <p className="mb-5 mt-2 max-w-xl text-sm leading-6 text-slate-600">
        Start typing their name. You don&apos;t need the exact username.
      </p>
      <ProviderSearch
        value={value}
        onChange={setValue}
        onSelect={(username) => void load(username)}
        pending={pending}
        actionLabel="Show payment details"
      />
      <div aria-live="polite">
        {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
        {result && (
          <div className="mt-6">
            <p className="mb-3 text-sm font-bold text-slate-900">
              How to pay @{result.username}
            </p>
            {result.methods.length > 0 ? (
              <MethodList methods={result.methods} />
            ) : (
              <p className="text-sm text-slate-600">
                They haven&apos;t added any payment details yet.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
