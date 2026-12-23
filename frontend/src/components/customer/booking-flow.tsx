"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Timer,
  UserCheck,
  X,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  rememberProvider,
  useCustomerHint,
  useCustomerToken,
  useMountedClient,
  clearRecentProviders,
  useRecentProviders,
} from "@/lib/customer-session";
import {
  bookingExtras,
  clock,
  formatDay,
  formatDuration,
  formatWhen,
  money,
  todayInputValue,
} from "@/lib/format";
import {
  applyDiscount,
  bestDiscount,
  computeDeposit,
  discountRule,
  effectiveRuleFor,
  maxQuantity,
} from "@/lib/booking-rules";
import {
  findFirstOpenDate,
  getDaySchedule,
  startTimeError,
  toIsoDate,
  weeklyDates,
} from "@/lib/slots";
import { readCache, writeCache } from "@/lib/swr-cache";
import { SpamNote } from "@/components/ui/auth-layout";
import BrandLoader from "@/components/ui/brand-loader";
import { useBackendWarmup, warmUpBackend } from "@/lib/server-warmup";
import ProviderSearch from "@/components/customer/provider-search";
import PaymentSubmitCard, {
  canPay,
} from "@/components/customer/payment-submit-card";
import TrackBooking from "@/components/customer/track-booking";
import MethodLogo from "@/components/ui/bank-logo";
import {
  BookingSummary,
  FIELD,
  HEADING,
  PANEL,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  StatusPills,
} from "@/components/customer/booking-ui";
import CopyButton from "@/components/ui/copy-button";
import type {
  Booking,
  PaymentMethodPublic,
  PublicAvailability,
  PublicProvider,
  Service,
} from "@/types/api";
import { TextArea, TextInput } from "@/components/ui/text-input";

interface BookingFlowProps {
  initialUsername?: string;
  initialReference?: string;
  embeddedInProfile?: boolean;
  onBooked?: (booking: Booking) => void;
}

export default function BookingFlow({
  initialUsername = "",
  initialReference = "",
  embeddedInProfile = false,
  onBooked,
}: BookingFlowProps) {
  const router = useRouter();
  const mounted = useMountedClient();
  const wakeState = useBackendWarmup();
  const [syncingLive, setSyncingLive] = useState(false);

  useEffect(() => {
    void warmUpBackend();
  }, []);
  const [activeTab, setActiveTab] = useState<"book" | "track">(
    initialReference ? "track" : "book",
  );

  // Customer session (optional!)
  const savedToken = useCustomerToken();
  const customerHint = useCustomerHint();
  const customerToken =
    customerHint?.awaiting_verification ? null : savedToken;
  const customerLabel = customerHint
    ? [customerHint.first_name, customerHint.last_name]
        .filter(Boolean)
        .join(" ") || customerHint.email
    : null;
  const [useSignedInAccount, setUseSignedInAccount] = useState(true);

  // Provider search & data
  const [usernameInput, setUsernameInput] = useState(initialUsername);
  const [loadedUsername, setLoadedUsername] = useState("");
  const recentProviders = useRecentProviders();
  const [provider, setProvider] = useState<PublicProvider | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [availability, setAvailability] = useState<PublicAvailability | null>(
    null,
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodPublic[]>(
    [],
  );
  const [loadingProvider, setLoadingProvider] = useState(false);
  const [providerError, setProviderError] = useState("");

  // Booking wizard state
  const [step, setStep] = useState<"schedule" | "details" | "confirmed">(
    "schedule",
  );
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(
    null,
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [wantedPeople, setWantedPeople] = useState(1);
  const [wantedSessions, setWantedSessions] = useState(1);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedTime, setSelectedTime] = useState<string>("");
  const [customTime, setCustomTime] = useState<string>("");

  // Guest details (no login required)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [submitPending, setSubmitPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);

  const [myBookings, setMyBookings] = useState<Booking[] | null>(null);
  const [myBookingsError, setMyBookingsError] = useState("");
  const showMyBookings =
    Boolean(customerToken) && activeTab === "track" && !embeddedInProfile;

  useEffect(() => {
    if (!showMyBookings || !customerToken) return;
    let active = true;
    api
      .customerBookings(customerToken)
      .then((items) => {
        if (!active) return;
        setMyBookings(items);
        setMyBookingsError("");
      })
      .catch((caught) => {
        if (!active) return;
        setMyBookingsError(
          caught instanceof ApiError && caught.status === 401
            ? "Your session has ended. Open your profile to sign in again."
            : caught instanceof ApiError
              ? caught.message
              : "Could not load your bookings.",
        );
      });
    return () => {
      active = false;
    };
  }, [showMyBookings, customerToken]);

  const loadProvider = useCallback(async (rawUsername: string) => {
    const clean = rawUsername.trim().replace(/^@/, "").toLowerCase();
    if (!clean) {
      setProviderError("Enter a provider username to load their schedule.");
      return;
    }

    setProviderError("");
    setSubmitError("");
    setCreatedBooking(null);
    setStep("schedule");
    setSelectedTime("");
    setCustomTime("");

    type CachedProviderBundle = {
      prov: PublicProvider;
      svcs: Service[];
      avail: PublicAvailability;
      methods: PaymentMethodPublic[];
    };
    const cached = readCache<CachedProviderBundle>(`provider:${clean}`);
    if (cached) {
      setProvider(cached.prov);
      setLoadedUsername(cached.prov.username);
      setUsernameInput(cached.prov.username);
      setServices(cached.svcs);
      setAvailability(cached.avail);
      setPaymentMethods(cached.methods);
      if (cached.svcs.length > 0) {
        const firstSvc = cached.svcs[0];
        setSelectedServiceId(firstSvc.id);
        setDurationMinutes(firstSvc.duration_minutes);
        // Use per-service rule for the notice/advance window calculation.
        const firstRule = effectiveRuleFor(firstSvc, cached.prov.booking_rules);
        const firstOpen = findFirstOpenDate(
          cached.avail,
          todayInputValue(),
          firstSvc.duration_minutes,
          { rules: firstRule, timezone: cached.prov.timezone },
        );
        if (firstOpen) setSelectedDate(firstOpen);
      }
      setSyncingLive(true);
    } else {
      setLoadingProvider(true);
    }

    try {
      const [prov, svcs, avail, methods] = await Promise.all([
        api.publicProvider(clean),
        api.publicServices(clean),
        api.publicAvailability(clean, todayInputValue(), 60),
        api.publicPaymentMethods(clean),
      ]);

      writeCache(`provider:${clean}`, { prov, svcs, avail, methods });
      setProvider(prov);
      setLoadedUsername(prov.username);
      setUsernameInput(prov.username);
      setServices(svcs);
      setAvailability(avail);
      setPaymentMethods(methods);
      rememberProvider(prov.username);

      if (svcs.length > 0) {
        const firstSvc = svcs[0];
        setSelectedServiceId(firstSvc.id);
        setDurationMinutes(firstSvc.duration_minutes);
        const firstRule = effectiveRuleFor(firstSvc, prov.booking_rules);
        const firstOpen = findFirstOpenDate(
          avail,
          todayInputValue(),
          firstSvc.duration_minutes,
          { rules: firstRule, timezone: prov.timezone },
        );
        if (firstOpen) setSelectedDate(firstOpen);
      } else {
        setSelectedServiceId(null);
      }
    } catch (caught) {
      if (!cached) {
        setProvider(null);
        setLoadedUsername("");
        setServices([]);
        setAvailability(null);
        setPaymentMethods([]);
        setProviderError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load this provider.",
        );
      }
    } finally {
      setLoadingProvider(false);
      setSyncingLive(false);
    }
  }, []);

  useEffect(() => {
    if (!initialUsername) return;
    let active = true;
    const clean = initialUsername.trim().replace(/^@/, "").toLowerCase();
    if (!clean) return;

    type CachedProviderBundle = {
      prov: PublicProvider;
      svcs: Service[];
      avail: PublicAvailability;
      methods: PaymentMethodPublic[];
    };
    const cached = readCache<CachedProviderBundle>(`provider:${clean}`);
    Promise.resolve().then(() => {
      if (!active || !cached) return;
      setProvider(cached.prov);
      setLoadedUsername(cached.prov.username);
      setUsernameInput(cached.prov.username);
      setServices(cached.svcs);
      setAvailability(cached.avail);
      setPaymentMethods(cached.methods);
      setSyncingLive(true);
      if (cached.svcs.length > 0) {
        const firstSvc = cached.svcs[0];
        setSelectedServiceId(firstSvc.id);
        setDurationMinutes(firstSvc.duration_minutes);
        const firstRule = effectiveRuleFor(firstSvc, cached.prov.booking_rules);
        const firstOpen = findFirstOpenDate(
          cached.avail,
          todayInputValue(),
          firstSvc.duration_minutes,
          { rules: firstRule, timezone: cached.prov.timezone },
        );
        if (firstOpen) setSelectedDate(firstOpen);
      }
    });

    Promise.all([
      api.publicProvider(clean),
      api.publicServices(clean),
      api.publicAvailability(clean, todayInputValue(), 60),
      api.publicPaymentMethods(clean),
    ])
      .then(([prov, svcs, avail, methods]) => {
        if (!active) return;
        writeCache(`provider:${clean}`, { prov, svcs, avail, methods });
        setProvider(prov);
        setLoadedUsername(prov.username);
        setUsernameInput(prov.username);
        setServices(svcs);
        setAvailability(avail);
        setPaymentMethods(methods);
        setProviderError("");
        rememberProvider(prov.username);
        if (svcs.length > 0) {
          const firstSvc = svcs[0];
          setSelectedServiceId(firstSvc.id);
          setDurationMinutes(firstSvc.duration_minutes);
          const firstRule = effectiveRuleFor(firstSvc, prov.booking_rules);
          const firstOpen = findFirstOpenDate(
            avail,
            todayInputValue(),
            firstSvc.duration_minutes,
            { rules: firstRule, timezone: prov.timezone },
          );
          if (firstOpen) setSelectedDate(firstOpen);
        } else {
          setSelectedServiceId(null);
        }
      })
      .catch((caught) => {
        if (!active || cached) return;
        setProvider(null);
        setProviderError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load this provider.",
        );
      })
      .finally(() => {
        if (active) setSyncingLive(false);
      });
    return () => {
      active = false;
    };
  }, [initialUsername]);

  const selectedService = useMemo(
    () => services.find((item) => item.id === selectedServiceId) ?? null,
    [services, selectedServiceId],
  );

  const effectiveDuration = selectedService
    ? selectedService.flexible_duration
      ? durationMinutes
      : selectedService.duration_minutes
    : 60;

  const visitPrice = useMemo(() => {
    if (!selectedService) return 0;
    const base = Number(selectedService.price);
    if (selectedService.pricing_type === "HOURLY") {
      return (base * effectiveDuration) / 60;
    }
    return base;
  }, [selectedService, effectiveDuration]);

  const maxPeople = maxQuantity(selectedService, "GROUP");
  const maxSessions = maxQuantity(selectedService, "SESSIONS");
  const people = Math.min(wantedPeople, maxPeople);
  const sessions = Math.min(wantedSessions, maxSessions);
  const fullPrice = visitPrice * people * sessions;
  const discount = bestDiscount(selectedService, people, sessions);
  const { off: discountOff, total: estimatedPrice } = applyDiscount(
    fullPrice,
    discount?.percent ?? 0,
  );

  // ---- EFFECTIVE RULE FOR THE CURRENTLY SELECTED SERVICE ----
  // This is what makes per-service overrides actually take effect in the UI.
  const effectiveRule = useMemo(
    () => effectiveRuleFor(selectedService, provider?.booking_rules),
    [selectedService, provider?.booking_rules],
  );

  const activeDate = selectedDate || (mounted ? todayInputValue() : "");

  // Schedule calculation honours the effective rule for the selected service
  // (min_notice_hours, max_advance_days come from the service override when set).
  const scheduleOptions = useMemo(
    () => ({
      rules: effectiveRule,
      timezone: provider?.timezone,
    }),
    [effectiveRule, provider?.timezone],
  );

  const daySchedule = useMemo(
    () =>
      getDaySchedule(
        availability,
        activeDate,
        effectiveDuration,
        30,
        scheduleOptions,
      ),
    [availability, activeDate, effectiveDuration, scheduleOptions],
  );

  // These now read from the effective rule (was: provider.booking_rules only).
  const paymentWindowMinutes = effectiveRule.payment_window_minutes;
  const estimatedDeposit = computeDeposit(estimatedPrice, effectiveRule);
  const hasDeposit = estimatedDeposit > 0;

  // Calendar grid for visible month (only evaluated in the browser after mount)
  const todayStr = mounted ? todayInputValue() : "";
  const maxDateStr = useMemo(() => {
    if (!mounted) return "";
    const d = new Date();
    d.setDate(d.getDate() + 59);
    return toIsoDate(d);
  }, [mounted]);

  const visibleMonth = useMemo(() => {
    if (!mounted) return null;
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return d;
  }, [mounted, monthOffset]);

  const year = visibleMonth ? visibleMonth.getFullYear() : 2026;
  const month = visibleMonth ? visibleMonth.getMonth() : 0;
  const daysInMonth = visibleMonth ? new Date(year, month + 1, 0).getDate() : 0;
  const firstDayOfWeek = visibleMonth ? new Date(year, month, 1).getDay() : 0;
  const monthLabel = visibleMonth
    ? visibleMonth.toLocaleDateString("en", {
        month: "long",
        year: "numeric",
      })
    : "";

  const chosenTime = selectedTime || customTime;
  const customTimeError = startTimeError(
    availability,
    activeDate,
    selectedTime ? "" : customTime,
    effectiveDuration,
    scheduleOptions,
  );
  const sessionDates = weeklyDates(
    availability,
    activeDate,
    chosenTime,
    effectiveDuration,
    sessions,
    scheduleOptions,
  );
  const tooFewDates = Boolean(chosenTime) && sessionDates.length < sessions;

  async function handleCreateBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !selectedService || !chosenTime) return;

    setSubmitPending(true);
    setSubmitError("");
    const idempotencyKey = crypto.randomUUID();

    try {
      let booking: Booking;
      if (customerToken && useSignedInAccount) {
        booking = await api.customerCreateBooking(
          customerToken,
          provider.username,
          {
            service_id: selectedService.id,
            appointment_date: activeDate,
            start_time: chosenTime,
            duration_minutes: effectiveDuration,
            notes: notes.trim() || null,
            people,
            extra_dates: sessionDates.slice(1),
          },
          idempotencyKey,
        );
      } else {
        booking = await api.createBooking(
          provider.username,
          {
            service_id: selectedService.id,
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim() || null,
            phone: phone.trim() || null,
            appointment_date: activeDate,
            start_time: chosenTime,
            duration_minutes: effectiveDuration,
            notes: notes.trim() || null,
            people,
            extra_dates: sessionDates.slice(1),
          },
          idempotencyKey,
        );
      }
      setCreatedBooking(booking);
      onBooked?.(booking);
      if (!embeddedInProfile) {
        router.push(`/book/checkout/${encodeURIComponent(booking.reference)}`);
        return;
      }
      setStep("confirmed");
    } catch (caught) {
      setSubmitError(
        caught instanceof ApiError
          ? caught.message
          : "Could not complete your booking. Please verify the selected time and try again.",
      );
    } finally {
      setSubmitPending(false);
    }
  }

  return (
    <div className="space-y-6">
      {(wakeState === "waking" || syncingLive) && (
        <div className="flex items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs font-medium text-blue-800">
          <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
          <span>
            {wakeState === "waking"
              ? "Server is waking up in the background — you can continue browsing and filling out details."
              : "Refreshing live availability in the background..."}
          </span>
        </div>
      )}
      {!embeddedInProfile && (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="grid w-full max-w-sm grid-cols-2 rounded-full border border-slate-200 bg-surface p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("book")}
              className={`rounded-full px-4 py-2.5 text-xs font-semibold transition sm:px-5 sm:text-sm ${
                activeTab === "book"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Book appointment
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("track")}
              className={`rounded-full px-4 py-2.5 text-xs font-semibold transition sm:px-5 sm:text-sm ${
                activeTab === "track"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {customerToken ? "My bookings" : "Track booking"}
            </button>
          </div>

          {customerToken ? (
            <div className="flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-medium text-blue-800">
              <UserCheck size={14} />
              <span>
                Signed in{customerLabel ? ` as ${customerLabel}` : ""}
              </span>
              <Link
                href="/profile"
                className="ml-1 font-bold underline hover:text-blue-900"
              >
                Open profile
              </Link>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No sign-in required to book.{" "}
              <Link
                href="/profile"
                className="font-semibold text-blue-600 hover:underline"
              >
                Have an account? Sign in
              </Link>
            </p>
          )}
        </div>
      )}

      {activeTab === "track" && !embeddedInProfile ? (
        <div className="space-y-6">
          {showMyBookings && (
            <div className={PANEL}>
              <h2 className={HEADING}>
                Your bookings
              </h2>
              {myBookingsError ? (
                <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {myBookingsError}
                </p>
              ) : myBookings === null ? (
                <BrandLoader inline />
              ) : myBookings.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  Nothing booked yet. Your bookings will appear here.
                </p>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {myBookings.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/book/checkout/${encodeURIComponent(item.reference)}`}
                        className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="min-w-0">
                          <span className="block font-semibold text-slate-900">
                            {item.service_name}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {item.provider_name ? `${item.provider_name} · ` : ""}
                            {formatDay(item.date)} at {clock(item.start_time)}
                            {bookingExtras(item) && ` · ${bookingExtras(item)}`}
                          </span>
                        </span>
                        <StatusPills booking={item} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <TrackBooking
            initialReference={initialReference}
            heading={
              showMyBookings ? "Find another booking" : "Track your booking"
            }
          />
        </div>
      ) : (
        <div className="space-y-6">
          {!initialUsername && (
            <div
              data-tour="provider-search"
              className="rounded-[28px] bg-blush-50 p-4 ring-1 ring-blush-200/40 sm:rounded-[36px] sm:p-6">
              <ProviderSearch
                value={usernameInput}
                onChange={setUsernameInput}
                onSelect={(username) => {
                  setUsernameInput(username);
                  loadProvider(username);
                }}
                pending={loadingProvider}
              />

              {recentProviders.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 px-2">
                  <span className="text-xs text-slate-500">Recent:</span>
                  {recentProviders.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setUsernameInput(item);
                        loadProvider(item);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        loadedUsername === item
                          ? "bg-blue-600 text-white"
                          : "bg-surface text-slate-600 hover:text-blue-600"
                      }`}
                    >
                      @{item}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={clearRecentProviders}
                    aria-label="Clear recent searches"
                    title="Clear recent searches"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
            </div>
          )}

          {providerError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {providerError}
            </div>
          )}

          {loadingProvider && <BrandLoader inline />}

          {!loadingProvider && provider && (
            <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-surface shadow-[0_24px_60px_-20px_rgba(30,18,72,.14)]">
              <div className="flex flex-col gap-5 border-b border-slate-100 bg-blush-50 p-5 sm:flex-row sm:items-center sm:p-8">
                <span
                  aria-hidden
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-blush-200 text-2xl font-bold uppercase text-white"
                >
                  {provider.business_name[0]}
                </span>
                <div className="min-w-0">
                  <h2 className={HEADING}>{provider.business_name}</h2>
                  {provider.description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                      {provider.description}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                    <span>@{provider.username}</span>
                    {provider.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={15} className="text-blue-600" />
                        {provider.location}
                      </span>
                    )}
                    {provider.maps_url && (
                      <a
                        href={provider.maps_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        Open in Google Maps
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {step === "confirmed" && createdBooking ? (
                <div className="grid items-start gap-6 p-4 sm:p-8 lg:grid-cols-[1.2fr_.8fr]">
                  <div>
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                      <Check size={26} strokeWidth={2.5} />
                    </span>
                    <h3 className={`mt-4 ${HEADING}`}>Your time is held</h3>
                    <p className="mb-6 mt-2 text-sm leading-6 text-slate-500">
                      {createdBooking.expires_at
                        ? `Choose how to pay the deposit before ${formatWhen(createdBooking.expires_at)}.`
                        : `${provider.business_name} will confirm your booking.`}
                    </p>
                    {canPay(createdBooking, paymentMethods) && (
                      <PaymentSubmitCard
                        booking={createdBooking}
                        methods={paymentMethods}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCreatedBooking(null);
                        setStep("schedule");
                        setSelectedTime("");
                        setCustomTime("");
                        setNotes("");
                      }}
                      className={`mt-5 w-full sm:w-auto ${SECONDARY_BUTTON}`}
                    >
                      Book another time
                    </button>
                  </div>
                  <BookingSummary
                    eyebrow={
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm">
                          {createdBooking.reference}
                        </span>
                        <CopyButton value={createdBooking.reference} />
                      </span>
                    }
                    service={createdBooking.service_name}
                    provider={provider.business_name}
                    location={provider.location}
                    mapsUrl={provider.maps_url}
                    date={createdBooking.date}
                    startTime={createdBooking.start_time}
                    duration={createdBooking.duration_minutes}
                    people={createdBooking.people}
                    sessions={sessionDates.slice(1).map((date) => ({
                      key: date,
                      label: `Then ${formatDay(date)}`,
                    }))}
                    lines={[
                      ...(createdBooking.discount_name
                        ? [
                            {
                              label: createdBooking.discount_name,
                              value: `-${money(createdBooking.discount_amount ?? 0, createdBooking.currency)}`,
                            },
                          ]
                        : []),
                      ...(Number(createdBooking.deposit_required) > 0
                        ? [
                            {
                              label: "Deposit",
                              value: money(
                                createdBooking.deposit_required,
                                createdBooking.currency,
                              ),
                            },
                          ]
                        : []),
                      {
                        label: "Total",
                        value: money(
                          createdBooking.total_price,
                          createdBooking.currency,
                        ),
                        strong: true,
                      },
                    ]}
                  >
                    <a
                      href={api.bookingCalendarUrl(createdBooking)}
                      download={`${createdBooking.reference}.ics`}
                      className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
                    >
                      <CalendarPlus size={16} />
                      Add to calendar
                    </a>
                  </BookingSummary>
                </div>
              ) : step === "details" && selectedService ? (
                <div className="grid items-start gap-6 p-4 sm:p-8 lg:grid-cols-[1.2fr_.8fr]">
                  <div>
                    <button
                      type="button"
                      onClick={() => setStep("schedule")}
                      className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-slate-500 hover:text-blue-600"
                    >
                      <ArrowLeft size={16} />
                      Change date or time
                    </button>

                    <h3 className={HEADING}>Who is this booking for?</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      {customerToken && useSignedInAccount
                        ? `We'll use the details on your account${customerLabel ? `, ${customerLabel}` : ""}.`
                        : "You don't need an account. We only need a way to reach you."}
                    </p>

                    {customerToken && (
                      <div className="mt-5 grid grid-cols-2 rounded-full bg-slate-100 p-1 text-sm font-semibold">
                        {[
                          { label: "My account", value: true },
                          { label: "Someone else", value: false },
                        ].map((option) => (
                          <button
                            key={option.label}
                            type="button"
                            aria-pressed={useSignedInAccount === option.value}
                            onClick={() => setUseSignedInAccount(option.value)}
                            className={`min-h-11 rounded-full px-3 transition ${
                              useSignedInAccount === option.value
                                ? "bg-surface text-slate-900 shadow-sm"
                                : "text-slate-500"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={handleCreateBooking}
                      className="mt-6 space-y-5"
                    >
                      {(!customerToken || !useSignedInAccount) && (
                        <>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <label className={LABEL}>
                              First name
                              <TextInput
                                kind="name"
                                required
                                autoComplete="given-name"
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                className={`mt-1.5 ${FIELD}`}
                              />
                            </label>
                            <label className={LABEL}>
                              Last name
                              <TextInput
                                kind="name"
                                required
                                autoComplete="family-name"
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                className={`mt-1.5 ${FIELD}`}
                              />
                            </label>
                            <label className={LABEL}>
                              Email
                              <TextInput
                                kind="email"
                                type="email"
                                autoComplete="email"
                                required={!phone.trim()}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className={`mt-1.5 ${FIELD}`}
                              />
                            </label>
                            <label className={LABEL}>
                              Phone
                              <TextInput
                                kind="phone"
                                type="tel"
                                autoComplete="tel"
                                required={!email.trim()}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+264 81 123 4567"
                                className={`mt-1.5 ${FIELD}`}
                              />
                            </label>
                          </div>
                          <div className="text-sm leading-6 text-slate-500">
                            Give us at least one. You&apos;ll use it to open
                            this booking again later.
                            {email.trim() && <SpamNote />}
                          </div>
                        </>
                      )}

                      <label className={`block ${LABEL}`}>
                        Anything {provider.business_name} should know?
                        (optional)
                        <TextArea
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className={`mt-1.5 resize-none ${FIELD}`}
                        />
                      </label>

                      <p className="flex items-start gap-3 rounded-3xl bg-blush-50 p-4 text-sm leading-6 text-slate-600">
                        <Timer
                          size={18}
                          className="mt-0.5 shrink-0 text-blue-600"
                        />
                        {hasDeposit
                          ? `We'll hold your time for ${formatDuration(paymentWindowMinutes)} while you choose how to pay the ${money(estimatedDeposit, provider.currency)} deposit.`
                          : `There is no deposit. ${provider.business_name} will confirm your booking.`}
                      </p>

                      {submitError && (
                        <p
                          role="alert"
                          className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700"
                        >
                          {submitError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitPending}
                        className={`w-full ${PRIMARY_BUTTON}`}
                      >
                        {submitPending ? "Booking..." : "Book and choose payment"}
                        <ArrowRight size={16} />
                      </button>
                    </form>
                  </div>

                  <BookingSummary
                    eyebrow="Your booking"
                    service={selectedService.name}
                    provider={provider.business_name}
                    location={provider.location}
                    date={activeDate}
                    startTime={chosenTime}
                    duration={effectiveDuration}
                    people={people}
                    sessions={sessionDates.slice(1).map((date) => ({
                      key: date,
                      label: `Then ${formatDay(date)}`,
                    }))}
                    lines={[
                      ...(discount
                        ? [
                            {
                              label: "Full price",
                              value: money(fullPrice, provider.currency),
                            },
                            {
                              label: `${discount.name} (${discount.percent}%)`,
                              value: `-${money(discountOff, provider.currency)}`,
                            },
                          ]
                        : []),
                      {
                        label: "Deposit",
                        value: hasDeposit
                          ? money(estimatedDeposit, provider.currency)
                          : "None",
                      },
                      {
                        label: "Total",
                        value: money(estimatedPrice, provider.currency),
                        strong: true,
                      },
                    ]}
                  >
                    {paymentMethods.length > 0 && (
                      <div>
                        <p className="text-xs text-[#C9BBF5]">You can pay with</p>
                        <ul className="mt-2.5 space-y-2.5">
                          {paymentMethods.map((method) => (
                            <li
                              key={method.id}
                              className="flex items-center gap-3 text-sm font-semibold"
                            >
                              <MethodLogo method={method} />
                              {method.method_type === "CASH"
                                ? "Cash at your appointment"
                                : method.display_name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </BookingSummary>
                </div>
              ) : (
                <div className="grid md:grid-cols-[0.9fr_1.1fr]">
                  {/* Column 1: Service selection */}
                  <div className="border-b border-slate-100 p-4 sm:p-8 md:border-b-0 md:border-r">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      1. Choose a service
                    </p>

                    {services.length === 0 ? (
                      <p className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                        This provider has no active services available yet.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-2.5">
                        {services.map((svc) => {
                          const active = svc.id === selectedServiceId;
                          const svcRule = effectiveRuleFor(
                            svc,
                            provider.booking_rules,
                          );
                          const svcDeposit = computeDeposit(
                            svc.pricing_type === "HOURLY"
                              ? (Number(svc.price) * svc.duration_minutes) / 60
                              : Number(svc.price),
                            svcRule,
                          );
                          return (
                            <button
                              key={svc.id}
                              type="button"
                              onClick={() => {
                                setSelectedServiceId(svc.id);
                                setDurationMinutes(svc.duration_minutes);
                                setSelectedTime("");
                              }}
                              className={`w-full rounded-2xl border p-4 text-left transition ${
                                active
                                  ? "border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/15"
                                  : "border-slate-200 hover:border-blue-300"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <span className="font-semibold text-slate-900">
                                  {svc.name}
                                </span>
                                {active && (
                                  <Check
                                    size={17}
                                    className="shrink-0 text-blue-600"
                                  />
                                )}
                              </div>
                              {svc.description && (
                                <p className="mt-1 text-xs leading-5 text-slate-500">
                                  {svc.description}
                                </p>
                              )}
                              <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-600">
                                <span>
                                  {svc.flexible_duration ? "Usually " : ""}
                                  {formatDuration(svc.duration_minutes)}
                                </span>
                                <span className="text-slate-900">
                                  {money(svc.price, provider.currency)}
                                  {svc.pricing_type === "HOURLY" ? " / hr" : ""}
                                </span>
                              </div>
                              {(svc.discounts ?? []).length > 0 && (
                                <span className="mt-2 flex flex-wrap gap-1.5">
                                  {svc.discounts?.map((item) => (
                                    <span
                                      key={item.id}
                                      className="rounded-full bg-blush-50 px-2.5 py-1 text-[11px] font-semibold text-slate-900"
                                    >
                                      {item.percent}% off {discountRule(item)}
                                    </span>
                                  ))}
                                </span>
                              )}
                              {/* Per-service deposit hint — shows the effective rule for THIS service */}
                              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                                <span>
                                  {svcRule.deposit_type === "FIXED"
                                    ? "Fixed deposit"
                                    : svcRule.deposit_percent > 0
                                      ? `Deposit: ${svcRule.deposit_percent}%`
                                      : "No deposit"}
                                </span>
                                {svcDeposit > 0 && (
                                  <span className="font-semibold text-blue-700">
                                    ≈ {money(svcDeposit, provider.currency)}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {selectedService?.flexible_duration && (
                      <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                        <Stepper
                          label="How long?"
                          value={durationMinutes}
                          min={shortestDuration(selectedService)}
                          max={longestDuration(selectedService)}
                          step={selectedService.duration_step_minutes}
                          format={formatDuration}
                          onChange={(value) => {
                            setDurationMinutes(value);
                            setSelectedTime("");
                          }}
                        />
                        <p className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600">
                          Price{" "}
                          <strong className="text-slate-900">
                            {money(visitPrice, provider.currency)}
                          </strong>
                          {selectedService.pricing_type === "FIXED" &&
                            " for any length"}
                        </p>
                      </div>
                    )}

                    {(maxPeople > 1 || maxSessions > 1) && (
                      <div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
                        {maxPeople > 1 && (
                          <Stepper
                            label="People"
                            value={people}
                            max={maxPeople}
                            onChange={setWantedPeople}
                          />
                        )}
                        {maxSessions > 1 && (
                          <Stepper
                            label="Weekly sessions"
                            value={sessions}
                            max={maxSessions}
                            onChange={setWantedSessions}
                          />
                        )}
                        <p
                          aria-live="polite"
                          className="border-t border-slate-200 pt-3 text-sm text-slate-600"
                        >
                          Total{" "}
                          {discount && (
                            <s className="text-slate-400">
                              {money(fullPrice, provider.currency)}
                            </s>
                          )}{" "}
                          <strong className="text-slate-900">
                            {money(estimatedPrice, provider.currency)}
                          </strong>
                          {discount && (
                            <span className="block text-xs font-semibold text-emerald-700">
                              {discount.name}: you save{" "}
                              {money(discountOff, provider.currency)}
                            </span>
                          )}
                        </p>
                      </div>
                    )}

                    <div className="mt-6 flex items-center gap-2 text-xs text-slate-400">
                      <ShieldCheck
                        size={15}
                        className="shrink-0 text-blue-600"
                      />
                      {customerToken
                        ? "You can book with your account or as a guest."
                        : "Guest booking supported — no sign-in needed."}
                    </div>
                  </div>

                  {/* Column 2: Calendar & Time Slots */}
                  <div className="p-4 sm:p-8">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      2. Pick a date and time
                    </p>

                    <div className="mt-4 flex items-center justify-between">
                      <h4 className="font-bold text-slate-900">{monthLabel}</h4>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          aria-label="Previous month"
                          onClick={() =>
                            setMonthOffset((v) => Math.max(0, v - 1))
                          }
                          disabled={monthOffset === 0}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ChevronLeft size={17} />
                        </button>
                        <button
                          type="button"
                          aria-label="Next month"
                          onClick={() =>
                            setMonthOffset((v) => Math.min(2, v + 1))
                          }
                          disabled={monthOffset >= 2}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-7 gap-1 text-center sm:gap-1.5">
                      {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                        <span
                          key={`${d}-${i}`}
                          className="pb-2 text-[11px] font-bold text-slate-400"
                        >
                          {d}
                        </span>
                      ))}
                      {Array.from({ length: firstDayOfWeek }, (_, i) => (
                        <span key={`blank-${i}`} />
                      ))}
                      {Array.from({ length: daysInMonth }, (_, i) => {
                        const dayNum = i + 1;
                        const cellDate = toIsoDate(
                          new Date(year, month, dayNum),
                        );
                        const inRange =
                          cellDate >= todayStr && cellDate <= maxDateStr;
                        const info = inRange
                          ? getDaySchedule(
                              availability,
                              cellDate,
                              effectiveDuration,
                              30,
                              scheduleOptions,
                            )
                          : { isOpen: false };
                        const disabled = !inRange || !info.isOpen;
                        const active = activeDate === cellDate;
                        return (
                          <button
                            key={dayNum}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setSelectedDate(cellDate);
                              setSelectedTime("");
                              setCustomTime("");
                            }}
                            className={`flex h-11 w-full items-center justify-center rounded-xl text-sm font-medium transition-colors ${
                              active
                                ? "bg-blue-600 text-white shadow-sm"
                                : disabled
                                  ? "cursor-not-allowed text-slate-300"
                                  : "bg-slate-100/70 text-slate-700 hover:bg-blue-300"
                            }`}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-6 border-t border-slate-100 pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900">
                          {activeDate && formatDay(activeDate)}
                        </p>
                        <span className="text-xs text-slate-400">
                          {daySchedule.isOpen
                            ? `${daySchedule.slots.length} slot(s) open`
                            : "Closed"}
                        </span>
                      </div>

                      {daySchedule.exception?.note && (
                        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                          Note: {daySchedule.exception.note}
                        </p>
                      )}

                      {daySchedule.slots.length > 0 ? (
                        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {daySchedule.slots.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => {
                                setSelectedTime(slot);
                                setCustomTime("");
                              }}
                              className={`rounded-xl border px-2 py-3 text-sm font-semibold transition sm:py-2.5 ${
                                selectedTime === slot
                                  ? "border-blue-600 bg-blue-600 text-white"
                                  : "border-slate-200 text-slate-700 hover:border-blue-500 hover:text-blue-600"
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                          {daySchedule.reason ??
                            `No available slots on this date for ${formatDuration(effectiveDuration)}. Pick another highlighted date.`}
                        </div>
                      )}

                      {daySchedule.windows.length > 0 && (
                        <div className="mt-4">
                          <label
                            htmlFor="custom-start"
                            className={`mb-1.5 block ${LABEL}`}
                          >
                            Or choose your own start time
                          </label>
                          <input
                            id="custom-start"
                            type="time"
                            aria-invalid={customTimeError ? true : undefined}
                            aria-describedby={
                              customTimeError ? "custom-start-error" : undefined
                            }
                            value={customTime}
                            onChange={(e) => {
                              setCustomTime(e.target.value);
                              setSelectedTime("");
                            }}
                            className={`${FIELD} aria-invalid:border-red-500!`}
                          />
                          {customTimeError && (
                            <p
                              id="custom-start-error"
                              role="alert"
                              className="mt-1.5 text-xs font-medium text-red-600"
                            >
                              {customTimeError}
                            </p>
                          )}
                        </div>
                      )}

                      {sessions > 1 && chosenTime && !customTimeError && (
                        <p
                          role="status"
                          className={`mt-4 rounded-xl px-4 py-3 text-xs leading-5 ${tooFewDates ? "bg-amber-50 text-amber-900" : "bg-blue-50 text-blue-900"}`}
                        >
                          {tooFewDates
                            ? `Only ${sessionDates.length} of ${sessions} weekly sessions fit at ${chosenTime}. Pick an earlier date, another time or fewer sessions.`
                            : `Your ${sessions} sessions at ${chosenTime}: ${sessionDates.map(formatDay).join("; ")}. Weeks that are closed or taken are skipped.`}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={
                          !selectedService ||
                          !chosenTime ||
                          Boolean(customTimeError) ||
                          tooFewDates
                        }
                        onClick={() => setStep("details")}
                        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        Continue
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!loadingProvider && !provider && !providerError && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-surface p-10 text-center">
              <CalendarDays size={32} className="mx-auto text-blue-600" />
              <h3 className="mt-4 text-lg font-bold text-slate-900">
                Who would you like to book?
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                Start typing a username or business name above. Close matches
                show up too, so the spelling does not have to be perfect.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const LABEL = "text-sm font-medium text-slate-700";

function shortestDuration(service: Service) {
  const step = service.duration_step_minutes;
  const least = Math.min(15, service.duration_minutes);
  return (
    service.duration_minutes -
    Math.floor((service.duration_minutes - least) / step) * step
  );
}

function longestDuration(service: Service) {
  const step = service.duration_step_minutes;
  const most = service.max_duration_minutes ?? 1440;
  return (
    service.duration_minutes +
    Math.floor((most - service.duration_minutes) / step) * step
  );
}

function Stepper({
  label,
  value,
  min = 1,
  max,
  step = 1,
  format = String,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const button =
    "flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-surface text-slate-700 transition hover:border-blue-400 disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Fewer: ${label}`}
          disabled={value - step < min}
          onClick={() => onChange(value - step)}
          className={button}
        >
          <Minus size={16} />
        </button>
        <output className="min-w-9 px-1 text-center text-sm font-bold text-slate-900">
          {format(value)}
        </output>
        <button
          type="button"
          aria-label={`More: ${label}`}
          disabled={value + step > max}
          onClick={() => onChange(value + step)}
          className={button}
        >
          <Plus size={16} />
        </button>
      </span>
    </div>
  );
}
