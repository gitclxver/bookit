"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, Check, Timer } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { clock, formatDay, formatWhen, money } from "@/lib/format";
import {
  useCustomerHint,
  useCustomerToken,
  useProviderToken,
} from "@/lib/customer-session";
import { announceEmailVerified, EMAIL_VERIFIED_KEY } from "@/lib/email-verified";
import BrandLoader from "@/components/ui/brand-loader";
import CopyButton from "@/components/ui/copy-button";
import PublicNav from "@/components/customer/public-nav";
import BookingEmailCard from "@/components/customer/booking-email-card";
import PaymentSubmitCard, {
  canPay,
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
import type {
  BookingTrack,
  PaymentMethodPublic,
  PublicProvider,
} from "@/types/api";

const ENDED = ["CANCELLED", "REJECTED"];
const OPEN = ["PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"];

function countdown(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${hours ? `${hours}:` : ""}${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

function describe(booking: BookingTrack, expired: boolean) {
  const provider = booking.provider_name;
  if (expired)
    return {
      title: "Your time to pay ran out",
      text: "This time is no longer held for you. You can make a new booking.",
    };
  if (ENDED.includes(booking.status))
    return {
      title: `This booking was ${booking.status.toLowerCase()}`,
      text: "You can make a new booking whenever you like.",
    };
  if (booking.status === "COMPLETED")
    return { title: "All done", text: `Thanks for booking with ${provider}.` };
  if (booking.status === "CONFIRMED")
    return {
      title: "You're booked in",
      text: `${provider} has confirmed your appointment.`,
    };
  if (booking.status === "PENDING_PAYMENT")
    return {
      title: "Your time is held",
      text: `Choose how to pay the ${money(booking.deposit_required, booking.currency)} deposit to keep it.`,
    };
  return {
    title: "Waiting for confirmation",
    text:
      booking.payment_status === "AWAITING_VERIFICATION"
        ? `${provider} is checking your payment and will confirm your booking.`
        : `${provider} has your booking and will confirm it.`,
  };
}

function Steps({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 sm:gap-3">
      {["Booked", "Payment", "Confirmed"].map((label, index) => {
        const done = index < current;
        return (
          <li
            key={label}
            aria-current={index === current ? "step" : undefined}
            className={`flex items-center gap-2 text-xs font-semibold sm:text-sm ${index <= current ? "text-slate-900" : "text-slate-400"}`}
          >
            {index > 0 && (
              <span
                className={`h-0.5 w-4 rounded-full sm:w-12 ${index <= current ? "bg-blue-600" : "bg-slate-200"}`}
              />
            )}
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs ${done ? "bg-blue-600 text-white" : index === current ? "bg-slate-100 text-blue-600 ring-2 ring-blue-600" : "bg-slate-100"}`}
            >
              {done ? <Check size={14} strokeWidth={3} /> : index + 1}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

function CheckoutContent() {
  const params = useParams<{ reference: string }>();
  const reference =
    typeof params.reference === "string"
      ? decodeURIComponent(params.reference).trim().toUpperCase()
      : "";
  const router = useRouter();
  const confirmToken = useSearchParams().get("confirm");
  const [confirmNote, setConfirmNote] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const token = useCustomerToken();
  const providerToken = useProviderToken();
  const hint = useCustomerHint();
  const customerLabel = hint
    ? [hint.first_name, hint.last_name].filter(Boolean).join(" ") || hint.email
    : null;

  const [booking, setBooking] = useState<BookingTrack | null>(null);
  const [provider, setProvider] = useState<PublicProvider | null>(null);
  const [methods, setMethods] = useState<PaymentMethodPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  const loadCheckout = useCallback(async () => {
    if (providerToken) {
      setLoading(false);
      return;
    }
    setError("");
    try {
      let tracked = await api.trackBooking(reference);
      if (tracked.series_reference)
        tracked = await api.trackBooking(tracked.series_reference);
      if (tracked.provider_username) {
        const [nextProvider, nextMethods] = await Promise.all([
          api.publicProvider(tracked.provider_username).catch(() => null),
          api.publicPaymentMethods(tracked.provider_username).catch(() => []),
        ]);
        setProvider(nextProvider);
        setMethods(nextMethods);
      }
      setBooking(tracked);
      setLocked(false);
    } catch (caught) {
      setBooking(null);
      if (caught instanceof ApiError && caught.status === 403) setLocked(true);
      else
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load this booking. Please try again.",
        );
    } finally {
      setLoading(false);
    }
  }, [providerToken, reference]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active && !confirmToken) void loadCheckout();
    });
    return () => {
      active = false;
    };
  }, [confirmToken, loadCheckout]);

  useEffect(() => {
    if (!confirmToken) return;
    api
      .verifyBookingEmail(confirmToken)
      .then(() => {
        setConfirmNote({
          ok: true,
          text: "Email confirmed. We will send updates about this booking there.",
        });
        announceEmailVerified();
      })
      .catch((caught) =>
        setConfirmNote({
          ok: false,
          text:
            caught instanceof ApiError
              ? caught.message
              : "Could not confirm your email. Please open the link again.",
        }),
      )
      .finally(() =>
        router.replace(`/book/checkout/${encodeURIComponent(reference)}`),
      );
  }, [confirmToken, reference, router]);

  useEffect(() => {
    if (booking?.email_state !== "pending") return;
    const refresh = () => void loadCheckout();
    const onStorage = (event: StorageEvent) => {
      if (event.key === EMAIL_VERIFIED_KEY) refresh();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [booking?.email_state, loadCheckout]);

  useEffect(() => {
    if (!booking?.expires_at || booking.status !== "PENDING_PAYMENT") return;
    const target = new Date(booking.expires_at).getTime();
    if (Number.isNaN(target)) return;
    const update = () => setRemainingMs(Math.max(0, target - Date.now()));
    const initial = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [booking?.expires_at, booking?.status]);

  const expired =
    booking?.status === "PENDING_PAYMENT" && remainingMs !== null && remainingMs <= 0;
  const over =
    booking !== null && (expired || ENDED.includes(booking.status));
  const state = booking && describe(booking, expired);
  const payable = booking !== null && !expired && canPay(booking, methods);
  const step = !booking
    ? 0
    : ["CONFIRMED", "COMPLETED"].includes(booking.status)
      ? 3
      : booking.status === "PENDING_PAYMENT"
        ? 1
        : 2;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-surface">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-40 -top-20 h-[500px] w-[500px] rounded-full bg-blush-50 blur-3xl" />
      </div>
      <PublicNav customerSignedIn={Boolean(token)} customerLabel={customerLabel} />

      <main className="relative mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        {confirmNote && (
          <p
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm ${confirmNote.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
          >
            {confirmNote.text}
          </p>
        )}

        {providerToken ? (
          <StaffNotice />
        ) : loading ? (
          <BrandLoader inline />
        ) : locked ? (
          <BookingAccessForm
            reference={reference}
            onOpen={() => {
              setLoading(true);
              void loadCheckout();
            }}
          />
        ) : error || !booking || !state ? (
          <section className={`${PANEL} text-center`}>
            <h1 className={HEADING}>We couldn&apos;t open this booking</h1>
            <p className="mt-3 text-sm text-red-700">{error}</p>
            <Link href="/book" className={`mt-6 ${PRIMARY_BUTTON}`}>
              Back to booking
            </Link>
          </section>
        ) : (
          <>
            <Link
              href={token ? "/profile" : `/book/${booking.provider_username}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-blue-600"
            >
              <ArrowLeft size={16} />
              {token ? "My bookings" : `Back to ${booking.provider_name}`}
            </Link>

            <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-xl">
                <StatusPills booking={booking} />
                <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.05] tracking-[-.055em] text-slate-900 sm:text-5xl">
                  {state.title}
                </h1>
                <p className="mt-4 text-base leading-7 text-slate-500">
                  {state.text}
                </p>
              </div>
              {booking.status === "PENDING_PAYMENT" && !expired && (
                <div className="flex shrink-0 items-center gap-4 rounded-3xl bg-blush-50 px-5 py-4 ring-1 ring-blush-200/40">
                  <Timer size={22} className="text-blue-600" />
                  <div>
                    <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">
                      {remainingMs === null ? "--:--" : countdown(remainingMs)}
                    </p>
                    <p className="text-xs text-slate-600">
                      {booking.expires_at &&
                        `Held until ${formatWhen(booking.expires_at)}`}
                    </p>
                  </div>
                </div>
              )}
            </header>

            {!over && <Steps current={step} />}

            <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_.8fr]">
              <div className="space-y-6">
                {payable ? (
                  <section className={PANEL}>
                    <h2 className={HEADING}>
                      {booking.pay_in_cash
                        ? "Your payment"
                        : "How would you like to pay?"}
                    </h2>
                    <div className="mt-5">
                      <PaymentSubmitCard
                        key={`${booking.payment_status}-${booking.status}`}
                        booking={booking}
                        methods={methods}
                        onChange={() => void loadCheckout()}
                      />
                    </div>
                  </section>
                ) : (
                  <section className={PANEL}>
                    <h2 className={HEADING}>
                      {over
                        ? "Book again"
                        : booking.payment_status === "PAID"
                          ? "Paid in full"
                          : "Nothing to pay right now"}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      {over
                        ? `See when ${booking.provider_name} is free next.`
                        : `If anything changes, you'll see it here.`}
                    </p>
                    {over && (
                      <Link
                        href={`/book/${booking.provider_username}`}
                        className={`mt-5 ${PRIMARY_BUTTON}`}
                      >
                        Find another time
                      </Link>
                    )}
                  </section>
                )}

                {!expired &&
                  booking.email_state &&
                  booking.email_state !== "account" &&
                  (booking.email_state === "confirmed" ||
                    OPEN.includes(booking.status)) && (
                    <BookingEmailCard booking={booking} onChange={setBooking} />
                  )}
              </div>

              <BookingSummary
                eyebrow={
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm">
                      {booking.reference}
                    </span>
                    <CopyButton value={booking.reference} />
                  </span>
                }
                service={booking.service_name}
                provider={booking.provider_name}
                location={provider?.location}
                mapsUrl={provider?.maps_url}
                date={booking.date}
                startTime={booking.start_time}
                duration={booking.duration_minutes}
                people={booking.people}
                sessions={booking.sessions?.map((item) => ({
                  key: item.reference,
                  label: `${formatDay(item.date)} at ${clock(item.start_time)}`,
                  off: ENDED.includes(item.status),
                }))}
                lines={[
                  ...(booking.discount_name
                    ? [
                        {
                          label: booking.discount_name,
                          value: `-${money(booking.discount_amount ?? 0, booking.currency)}`,
                        },
                      ]
                    : []),
                  {
                    label: "Deposit",
                    value:
                      Number(booking.deposit_required) > 0
                        ? money(booking.deposit_required, booking.currency)
                        : "None",
                  },
                  {
                    label: "Total",
                    value: money(booking.total_price, booking.currency),
                    strong: true,
                  },
                ]}
              >
                {!over && (
                  <a
                    href={api.bookingCalendarUrl(booking)}
                    download={`${booking.reference}.ics`}
                    className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
                  >
                    <CalendarPlus size={16} />
                    Add to calendar
                  </a>
                )}
                <p className="text-xs leading-5 text-[#C9BBF5]">
                  Keep your reference. With it and the email or phone number you
                  booked with, you can come back to this page.
                </p>
              </BookingSummary>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <CheckoutContent />
    </Suspense>
  );
}
