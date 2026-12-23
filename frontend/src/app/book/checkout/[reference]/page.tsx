"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock3,
  Info,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Users,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  bookingStatusClass,
  clock,
  endTime,
  formatWhen,
  money,
  paymentStatusClass,
  titleCase,
} from "@/lib/format";
import {
  useCustomerHint,
  useCustomerToken,
  useProviderToken,
} from "@/lib/customer-session";
import BrandLoader from "@/components/ui/brand-loader";
import PublicNav from "@/components/customer/public-nav";
import BookingEmailCard from "@/components/customer/booking-email-card";
import { announceEmailVerified, EMAIL_VERIFIED_KEY } from "@/lib/email-verified";
import PaymentSubmitCard from "@/components/customer/payment-submit-card";
import CopyButton from "@/components/ui/copy-button";
import type {
  BookingTrack,
  PaymentMethodPublic,
  PublicProvider,
} from "@/types/api";

function formatCountdown(ms: number): string {
  if (ms <= 0) return "0m 00s";
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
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
  const [error, setError] = useState("");
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  const loadCheckout = useCallback(async () => {
    if (providerToken) {
      setLoading(false);
      return;
    }
    if (!reference) {
      setError("No booking reference provided.");
      setLoading(false);
      return;
    }
    setError("");
    try {
      let tracked = await api.trackBooking(reference);
      if (tracked.series_reference)
        tracked = await api.trackBooking(tracked.series_reference);
      setBooking(tracked);

      if (tracked.provider_username) {
        const [prov, payMethods] = await Promise.all([
          api.publicProvider(tracked.provider_username).catch(() => null),
          api.publicPaymentMethods(tracked.provider_username).catch(() => []),
        ]);
        setProvider(prov);
        setMethods(payMethods);
      }
    } catch (caught) {
      setBooking(null);
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not load checkout details for this booking reference.",
      );
    } finally {
      setLoading(false);
    }
  }, [providerToken, reference]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadCheckout();
    });
    return () => {
      active = false;
    };
  }, [loadCheckout]);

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
        void loadCheckout();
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
  }, [confirmToken, loadCheckout, reference, router]);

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
    if (!booking?.expires_at || booking.status !== "PENDING_PAYMENT") {
      return;
    }
    const target = new Date(booking.expires_at).getTime();
    if (Number.isNaN(target)) return;

    const update = () => {
      setRemainingMs(Math.max(0, target - Date.now()));
    };
    const initial = window.setTimeout(update, 0);
    const interval = window.setInterval(update, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [booking?.expires_at, booking?.status]);

  const depositNum = booking ? Number(booking.deposit_required) : 0;
  const totalNum = booking ? Number(booking.total_price) : 0;
  const acceptsPayment =
    booking !== null &&
    (booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED") &&
    booking.payment_status !== "PAID";

  const isExpired =
    booking?.status === "PENDING_PAYMENT" &&
    remainingMs !== null &&
    remainingMs <= 0;

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNav customerSignedIn={Boolean(token)} customerLabel={customerLabel} />

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-10">
        {confirmNote && (
          <p
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm ${confirmNote.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
          >
            {confirmNote.text}
          </p>
        )}
        {providerToken ? (
          <div className="space-y-4 rounded-3xl border border-amber-200 bg-white p-6 text-center shadow-sm sm:p-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <ShieldAlert size={24} />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              Customer checkout is unavailable for provider accounts
            </h1>
            <p className="mx-auto max-w-md text-sm text-slate-600">
              You are currently signed in to a Provider Workspace. Providers
              cannot access the customer checkout page or submit customer
              payments.
            </p>
            <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
              <Link
                href="/dashboard/payments"
                className="inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto"
              >
                Go to Provider Payments
              </Link>
              <Link
                href="/dashboard/bookings"
                className="inline-flex w-full items-center justify-center rounded-full border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
              >
                View Bookings
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href={
                  booking?.provider_username
                    ? `/book/${booking.provider_username}`
                    : "/book"
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600"
              >
                <ArrowLeft size={14} />
                Back to booking page
              </Link>

              {token && (
                <Link
                  href="/profile"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Manage all bookings in Profile →
                </Link>
              )}
            </div>

            {loading && <BrandLoader inline />}

            {!loading && error && (
              <div className="space-y-4 rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
                <p className="text-base font-bold text-slate-900">
                  Checkout unavailable
                </p>
                <p className="text-sm text-red-700">{error}</p>
                <Link
                  href="/book"
                  className="inline-flex w-full items-center justify-center rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto sm:py-2.5"
                >
                  Return to booking page
                </Link>
              </div>
            )}

            {!loading && booking && (
              <>
                {/* Status & Reservation Banner */}
                <section
                  className={`rounded-3xl border p-4 shadow-sm sm:p-7 ${
                booking.status === "CONFIRMED"
                  ? "border-emerald-200 bg-emerald-50/70"
                  : booking.status === "CANCELLED" ||
                      booking.status === "REJECTED" ||
                      isExpired
                    ? "border-red-200 bg-red-50/70"
                    : booking.status === "PENDING_CONFIRMATION"
                      ? "border-blue-200 bg-blue-50/70"
                      : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
                    {booking.status === "CONFIRMED" ? (
                      <CheckCircle2 size={22} className="text-emerald-600" />
                    ) : booking.status === "PENDING_PAYMENT" ? (
                      <Timer size={22} className="text-amber-600" />
                    ) : (
                      <Clock3 size={22} className="text-blue-600" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusClass(booking.status)}`}
                      >
                        {titleCase(booking.status)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${paymentStatusClass(booking.payment_status)}`}
                      >
                        {titleCase(booking.payment_status)}
                      </span>
                    </div>
                    <h1 className="mt-2 text-xl font-bold text-slate-900 sm:text-2xl">
                      {booking.status === "CONFIRMED"
                        ? "Your booking is confirmed"
                        : booking.status === "PENDING_CONFIRMATION"
                          ? "Booking reserved — awaiting provider approval"
                          : isExpired
                            ? "Deposit window expired"
                            : booking.status === "CANCELLED" ||
                                booking.status === "REJECTED"
                              ? `Booking ${booking.status.toLowerCase()}`
                              : "Slot reserved — submit your deposit to confirm"}
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-slate-700">
                      {booking.status === "PENDING_PAYMENT" && !isExpired
                        ? `Your appointment time is reserved while you complete the ${money(depositNum, booking.currency)} deposit within the time limit. Once submitted, the provider will verify receipt and confirm your booking.`
                        : booking.status === "PENDING_CONFIRMATION"
                          ? "Your slot is reserved and the provider has been notified. Once they verify your deposit (if applicable), they will confirm your appointment."
                          : booking.status === "CONFIRMED"
                            ? "The provider has approved and confirmed your appointment."
                            : "This booking is no longer active. You can create a new booking anytime."}
                    </p>
                  </div>
                </div>

                {booking.status === "PENDING_PAYMENT" &&
                  booking.expires_at && (
                    <div className="w-full shrink-0 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-left shadow-sm sm:w-auto sm:text-right">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                        Deposit time limit
                      </p>
                      <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                        {remainingMs !== null
                          ? formatCountdown(remainingMs)
                          : "Active"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Until {formatWhen(booking.expires_at)}
                      </p>
                    </div>
                  )}
              </div>
            </section>

            {booking.email_state &&
              booking.email_state !== "account" &&
              (booking.email_state === "confirmed" ||
                ["PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"].includes(
                  booking.status,
                )) && (
                <BookingEmailCard booking={booking} onChange={setBooking} />
              )}

            {/* 3-Step Workflow Clarity */}
            <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 sm:p-5">
              {[
                {
                  step: "1. Slot reserved",
                  desc: "Your booking is created and held immediately.",
                  done: true,
                },
                {
                  step: "2. Deposit option & notice",
                  desc:
                    depositNum > 0
                      ? `Submit your ${money(depositNum, booking.currency)} transfer reference before the deadline.`
                      : "No deposit required — ready for provider confirmation.",
                  done:
                    depositNum === 0 ||
                    booking.payment_status !== "UNPAID" ||
                    booking.status === "PENDING_CONFIRMATION" ||
                    booking.status === "CONFIRMED",
                },
                {
                  step: "3. Provider approval",
                  desc: "Provider verifies receipt and confirms your appointment.",
                  done:
                    booking.status === "CONFIRMED" ||
                    booking.status === "COMPLETED",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className={`rounded-xl border p-3.5 ${
                    item.done
                      ? "border-emerald-200 bg-emerald-50/40"
                      : "border-slate-100 bg-slate-50/60"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">
                    {item.step}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {item.desc}
                  </p>
                </div>
              ))}
            </section>

            <div className="grid gap-6 lg:grid-cols-[1.25fr_0.85fr]">
              {/* Left: Payment Options & Checkout Form */}
              <div className="space-y-5">
                {acceptsPayment && !isExpired ? (
                  <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                    <h2 className="text-lg font-bold text-slate-900">
                      Choose a payment option
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Pay now using any of {booking.provider_name}&apos;s
                      methods below, or return before the time limit using your
                      reference code.
                    </p>

                    <div className="mt-4">
                      <PaymentSubmitCard
                        bookingReference={booking.reference}
                        currency={booking.currency}
                        defaultAmount={depositNum > 0 ? depositNum : totalNum}
                        depositRequired={depositNum}
                        methods={methods}
                        onSubmitted={() => {
                          void loadCheckout();
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">
                      Payment status: {titleCase(booking.payment_status)}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600">
                      {booking.status === "PENDING_CONFIRMATION"
                        ? "Your payment details have been recorded (or no deposit was needed). The provider has been notified and will review and confirm your booking."
                        : booking.status === "CONFIRMED"
                          ? "Your booking is confirmed and all required payments are up to date."
                          : "This booking is not currently accepting new payments."}
                    </p>
                  </div>
                )}

                {/* Transparency & Notification Disclaimers */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Info
                      size={18}
                      className="mt-0.5 shrink-0 text-blue-600"
                    />
                    <div className="space-y-1.5 text-xs leading-5 text-slate-600">
                      <p className="font-semibold text-slate-900">
                        How BookIt checkout works
                      </p>
                      <p>
                        <strong>No automatic uploads or charges:</strong>{" "}
                        Submitting payment details here does not upload files to
                        a server or automatically debit your account. It records
                        your transfer reference/link, updates your booking
                        status, and notifies the provider.
                      </p>
                      <p>
                        <strong>Status updates:</strong> Once your email is
                        confirmed, we email you when the provider verifies your
                        deposit, confirms your appointment or changes it.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Reservation Summary */}
              <aside className="h-fit space-y-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Reservation summary
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {booking.reference}
                    </span>
                    <CopyButton
                      value={booking.reference}
                      label="Copy reference"
                      copiedLabel="Copied!"
                    />
                  </div>
                </div>

                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-400">Provider</p>
                    <p className="font-semibold text-slate-900">
                      {booking.provider_name}
                    </p>
                    {provider?.location && (
                      <p className="text-xs text-slate-500">
                        {provider.location}
                      </p>
                    )}
                    {provider?.maps_url && (
                      <a
                        href={provider.maps_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        <MapPin size={14} />
                        Open in Google Maps
                      </a>
                    )}
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">Service</p>
                    <p className="font-semibold text-slate-900">
                      {booking.service_name}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-slate-700">
                    <CalendarDays size={15} className="text-slate-400" />
                    <span>{booking.date}</span>
                  </div>

                  <div className="flex items-center gap-2 text-slate-700">
                    <Clock3 size={15} className="text-slate-400" />
                    <span>
                      {clock(booking.start_time)} –{" "}
                      {endTime(booking.start_time, booking.duration_minutes)} (
                      {booking.duration_minutes} min)
                    </span>
                  </div>
                  {(booking.people ?? 1) > 1 && (
                    <div className="flex items-center gap-2 text-slate-700">
                      <Users size={15} className="text-slate-400" />
                      <span>{booking.people} people</span>
                    </div>
                  )}
                  {(booking.sessions ?? []).length > 0 && (
                    <div>
                      <p className="text-xs text-slate-400">
                        {booking.sessions?.length} sessions
                      </p>
                      <ul className="mt-1 space-y-1">
                        {booking.sessions?.map((item) => (
                          <li
                            key={item.reference}
                            className={
                              ["CANCELLED", "REJECTED"].includes(item.status)
                                ? "text-slate-400 line-through"
                                : "text-slate-700"
                            }
                          >
                            {item.date} at {clock(item.start_time)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-4 text-sm">
                  {booking.discount_name && (
                    <div className="flex justify-between gap-3 text-emerald-700">
                      <span>{booking.discount_name}</span>
                      <strong>
                        -{money(booking.discount_amount ?? 0, booking.currency)}
                      </strong>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total price</span>
                    <strong className="text-slate-900">
                      {money(booking.total_price, booking.currency)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Deposit required</span>
                    <strong className="text-blue-700">
                      {depositNum > 0
                        ? money(booking.deposit_required, booking.currency)
                        : "None"}
                    </strong>
                  </div>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  <a
                    href={api.bookingCalendarUrl(booking.reference)}
                    download={`${booking.reference}.ics`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarPlus size={16} />
                    Add to calendar (.ics)
                  </a>
                  <Link
                    href={`/book?ref=${encodeURIComponent(booking.reference)}`}
                    className="inline-flex w-full items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Track this booking anytime
                  </Link>
                </div>

                <div className="flex items-start gap-2 text-[11px] text-slate-400">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-blue-600" />
                  <span>
                    Save your reference code ({booking.reference}) so you can
                    check status or return to pay within the time limit.
                  </span>
                </div>
              </aside>
            </div>
          </>
        )}
          </>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={<BrandLoader />}
    >
      <CheckoutContent />
    </Suspense>
  );
}
