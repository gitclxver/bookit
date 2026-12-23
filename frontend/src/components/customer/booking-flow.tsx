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
  Clock3,
  CreditCard,
  Info,
  MapPin,
  Minus,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Timer,
  UserCheck,
  Users,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  rememberProvider,
  useCustomerHint,
  useCustomerToken,
  useMountedClient,
  useRecentProviders,
} from "@/lib/customer-session";
import {
  bookingExtras,
  bookingStatusClass,
  clock,
  endTime,
  formatWhen,
  money,
  paymentMethodLabel,
  paymentStatusClass,
  titleCase,
  todayInputValue,
} from "@/lib/format";
import {
  applyDiscount,
  bestDiscount,
  computeDeposit,
  depositLabel,
  discountRule,
  effectiveRuleFor,
  maxQuantity,
} from "@/lib/booking-rules";
import { findFirstOpenDate, getDaySchedule, toIsoDate, weeklyDates } from "@/lib/slots";
import { readCache, writeCache } from "@/lib/swr-cache";
import { SpamNote } from "@/components/ui/auth-layout";
import BrandLoader from "@/components/ui/brand-loader";
import { useBackendWarmup, warmUpBackend } from "@/lib/server-warmup";
import ProviderSearch from "@/components/customer/provider-search";
import PaymentSubmitCard from "@/components/customer/payment-submit-card";
import CopyButton from "@/components/ui/copy-button";
import type {
  Booking,
  BookingTrack,
  PaymentMethodPublic,
  PublicAvailability,
  PublicProvider,
  Service,
} from "@/types/api";

interface BookingFlowProps {
  initialUsername?: string;
  initialReference?: string;
  embeddedInProfile?: boolean;
  onBooked?: (booking: Booking) => void;
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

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

  // Track booking state
  const [trackRefInput, setTrackRefInput] = useState(initialReference);
  const [trackResult, setTrackResult] = useState<BookingTrack | null>(null);
  const [trackPending, setTrackPending] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [trackProviderUsername, setTrackProviderUsername] = useState("");
  const [trackPaymentMethods, setTrackPaymentMethods] = useState<
    PaymentMethodPublic[]
  >([]);
  const [loadingTrackMethods, setLoadingTrackMethods] = useState(false);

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

  const handleTrackLookup = useCallback(async (rawRef: string) => {
    const cleanRef = rawRef.trim().toUpperCase();
    if (!cleanRef) {
      setTrackError("Enter your booking reference (e.g. BK-...).");
      return;
    }
    setTrackPending(true);
    setTrackError("");
    try {
      const result = await api.trackBooking(cleanRef);
      setTrackResult(result);
    } catch (caught) {
      setTrackResult(null);
      setTrackError(
        caught instanceof ApiError
          ? caught.message
          : "Could not find a booking with that reference.",
      );
    } finally {
      setTrackPending(false);
    }
  }, []);

  useEffect(() => {
    if (!initialReference) return;
    let active = true;
    const cleanRef = initialReference.trim().toUpperCase();
    if (!cleanRef) return;
    api
      .trackBooking(cleanRef)
      .then((result) => {
        if (!active) return;
        setTrackResult(result);
        setTrackError("");
      })
      .catch((caught) => {
        if (!active) return;
        setTrackResult(null);
        setTrackError(
          caught instanceof ApiError
            ? caught.message
            : "Could not find a booking with that reference.",
        );
      });
    return () => {
      active = false;
    };
  }, [initialReference]);

  const selectedService = useMemo(
    () => services.find((item) => item.id === selectedServiceId) ?? null,
    [services, selectedServiceId],
  );

  const effectiveDuration = selectedService
    ? selectedService.pricing_type === "HOURLY"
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
  const depositShortLabel = depositLabel(effectiveRule, (n) =>
    money(n, provider?.currency ?? "NAD"),
  );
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

  async function loadTrackProviderMethods(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const clean = trackProviderUsername.trim().replace(/^@/, "").toLowerCase();
    if (!clean) return;
    setLoadingTrackMethods(true);
    setTrackError("");
    try {
      const methods = await api.publicPaymentMethods(clean);
      setTrackPaymentMethods(methods);
    } catch (caught) {
      setTrackError(
        caught instanceof ApiError
          ? caught.message
          : "Could not load payment methods for that provider.",
      );
    } finally {
      setLoadingTrackMethods(false);
    }
  }

  const effectiveTrackMethods =
    trackPaymentMethods.length > 0 ? trackPaymentMethods : paymentMethods;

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
          <div className="grid w-full max-w-sm grid-cols-2 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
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
        <div className="space-y-6 rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm sm:p-8">
          {showMyBookings && (
            <div className="border-b border-slate-100 pb-6">
              <h2 className="text-xl font-bold text-slate-900">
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
                            {item.date} at {clock(item.start_time)}
                            {bookingExtras(item) && ` · ${bookingExtras(item)}`}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-wrap gap-2 text-xs font-semibold">
                          <span
                            className={`rounded-full px-3 py-1 ${bookingStatusClass(item.status)}`}
                          >
                            {titleCase(item.status)}
                          </span>
                          <span
                            className={`rounded-full px-3 py-1 ${paymentStatusClass(item.payment_status)}`}
                          >
                            {titleCase(item.payment_status)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {showMyBookings ? "Find another booking" : "Track your booking"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your booking reference to check status, download a calendar
              invite, or submit deposit payment proof.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleTrackLookup(trackRefInput);
            }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={trackRefInput}
                onChange={(e) => setTrackRefInput(e.target.value)}
                placeholder="e.g. BK-8F29A1B3C4"
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm uppercase outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={trackPending}
              className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {trackPending ? "Searching..." : "Find booking"}
            </button>
          </form>

          {trackError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {trackError}
            </p>
          )}

          {trackResult && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/50 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Reference {trackResult.reference}
                    </p>
                    <CopyButton
                      value={trackResult.reference}
                      label="Copy reference"
                      copiedLabel="Copied!"
                    />
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-slate-900">
                    {trackResult.service_name}
                  </h3>
                  <p className="text-sm text-slate-600">
                    with {trackResult.provider_name}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${bookingStatusClass(trackResult.status)}`}
                  >
                    {titleCase(trackResult.status)}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${paymentStatusClass(trackResult.payment_status)}`}
                  >
                    {titleCase(trackResult.payment_status)}
                  </span>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-400">Date &amp; time</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {trackResult.date} · {clock(trackResult.start_time)} –{" "}
                    {endTime(
                      trackResult.start_time,
                      trackResult.duration_minutes,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Total price</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {trackResult.series_reference
                      ? `Included in ${trackResult.series_reference}`
                      : money(trackResult.total_price, trackResult.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Deposit required</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {money(trackResult.deposit_required, trackResult.currency)}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <a
                  href={api.bookingCalendarUrl(trackResult.reference)}
                  download={`${trackResult.reference}.ics`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto sm:py-2.5"
                >
                  <CalendarPlus size={15} />
                  Add to calendar (.ics)
                </a>
                <Link
                  href={`/book/checkout/${encodeURIComponent(trackResult.reference)}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700 sm:w-auto sm:py-2.5"
                >
                  <CreditCard size={15} />
                  Open checkout page
                </Link>
              </div>

              {!trackResult.series_reference &&
                (trackResult.status === "PENDING_PAYMENT" ||
                trackResult.status === "CONFIRMED") &&
                trackResult.payment_status !== "PAID" && (
                  <div className="space-y-4 border-t border-slate-200 pt-5">
                    {effectiveTrackMethods.length === 0 ? (
                      <form
                        onSubmit={loadTrackProviderMethods}
                        className="flex flex-col gap-3 sm:flex-row sm:items-end"
                      >
                        <div className="flex-1">
                          <label className="mb-1.5 block text-xs font-medium text-slate-600">
                            Need to pay? Enter provider&apos;s @username to load
                            their bank details
                          </label>
                          <input
                            value={trackProviderUsername}
                            onChange={(e) =>
                              setTrackProviderUsername(e.target.value)
                            }
                            placeholder="e.g. northstar_learning"
                            className={inputClass}
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loadingTrackMethods}
                          className="rounded-full bg-slate-900 px-5 py-3 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          {loadingTrackMethods
                            ? "Loading..."
                            : "Load payment methods"}
                        </button>
                      </form>
                    ) : (
                      <PaymentSubmitCard
                        bookingReference={trackResult.reference}
                        currency={trackResult.currency}
                        defaultAmount={
                          Number(trackResult.deposit_required) > 0
                            ? Number(trackResult.deposit_required)
                            : Number(trackResult.total_price)
                        }
                        depositRequired={Number(trackResult.deposit_required)}
                        methods={effectiveTrackMethods}
                        onSubmitted={() =>
                          handleTrackLookup(trackResult.reference)
                        }
                      />
                    )}
                  </div>
                )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {!initialUsername && (
            <div
              data-tour="provider-search"
              className="rounded-[28px] bg-[#FDEAF6] p-4 ring-1 ring-[#F0B6E4]/40 sm:rounded-[36px] sm:p-6">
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
                          : "bg-white text-slate-600 hover:text-blue-600"
                      }`}
                    >
                      @{item}
                    </button>
                  ))}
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
            <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_60px_-20px_rgba(30,18,72,.14)]">
              {/* Provider banner */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-6 py-6 sm:px-8">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    @{provider.username}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                    {provider.business_name}
                  </h2>
                  {provider.description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                      {provider.description}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                    {provider.location && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} className="text-slate-400" />
                        {provider.location}
                      </span>
                    )}
                    {provider.maps_url && (
                      <a
                        href={provider.maps_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        <MapPin size={14} />
                        Open in Google Maps
                      </a>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={14} className="text-slate-400" />
                      {provider.timezone} · {provider.currency}
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Live availability
                </span>
              </div>

              {step === "confirmed" && createdBooking ? (
                <div className="space-y-6 p-6 sm:p-8">
                  <div className="flex flex-col items-center text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <Check size={28} strokeWidth={2.5} />
                    </div>
                    <h3 className="mt-4 text-2xl font-bold text-slate-900">
                      Booking created
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Save your reference code to track or pay for your booking
                      anytime.
                    </p>
                  </div>

                  <div className="mx-auto max-w-xl space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-slate-500">Reference</span>
                      <div className="flex items-center gap-2">
                        <strong className="font-mono text-slate-900">
                          {createdBooking.reference}
                        </strong>
                        <CopyButton
                          value={createdBooking.reference}
                          label="Copy reference"
                          copiedLabel="Copied!"
                        />
                      </div>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Service</span>
                      <strong className="text-slate-900">
                        {createdBooking.service_name}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Appointment</span>
                      <strong className="text-slate-900">
                        {createdBooking.date} ·{" "}
                        {clock(createdBooking.start_time)} –{" "}
                        {endTime(
                          createdBooking.start_time,
                          createdBooking.duration_minutes,
                        )}
                      </strong>
                    </div>
                    {sessionDates.length > 1 && (
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">All sessions</span>
                        <strong className="text-right text-slate-900">
                          {sessionDates.join(", ")}
                        </strong>
                      </div>
                    )}
                    {createdBooking.discount_name && (
                      <div className="flex justify-between gap-3 text-emerald-700">
                        <span>{createdBooking.discount_name}</span>
                        <strong>
                          -
                          {money(
                            createdBooking.discount_amount ?? 0,
                            createdBooking.currency,
                          )}
                        </strong>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Status</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusClass(createdBooking.status)}`}
                      >
                        {titleCase(createdBooking.status)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">Total price</span>
                      <strong className="text-slate-900">
                        {money(
                          createdBooking.total_price,
                          createdBooking.currency,
                        )}
                      </strong>
                    </div>
                    {Number(createdBooking.deposit_required) > 0 && (
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Deposit required</span>
                        <strong className="text-blue-700">
                          {money(
                            createdBooking.deposit_required,
                            createdBooking.currency,
                          )}
                        </strong>
                      </div>
                    )}
                    {createdBooking.expires_at && (
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">
                          Payment window ends
                        </span>
                        <span className="text-xs font-medium text-amber-700">
                          {formatWhen(createdBooking.expires_at)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mx-auto max-w-xl space-y-5">
                    {(createdBooking.status === "PENDING_PAYMENT" ||
                      createdBooking.status === "CONFIRMED") && (
                      <PaymentSubmitCard
                        bookingReference={createdBooking.reference}
                        currency={createdBooking.currency}
                        defaultAmount={
                          Number(createdBooking.deposit_required) > 0
                            ? Number(createdBooking.deposit_required)
                            : Number(createdBooking.total_price)
                        }
                        depositRequired={Number(
                          createdBooking.deposit_required,
                        )}
                        methods={paymentMethods}
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <a
                        href={api.bookingCalendarUrl(createdBooking.reference)}
                        download={`${createdBooking.reference}.ics`}
                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <CalendarPlus size={16} />
                        Add to calendar (.ics)
                      </a>
                      <Link
                        href={`/book/checkout/${encodeURIComponent(createdBooking.reference)}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <CreditCard size={16} />
                        Open full checkout page
                      </Link>
                      {!embeddedInProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            setTrackRefInput(createdBooking.reference);
                            setActiveTab("track");
                            handleTrackLookup(createdBooking.reference);
                          }}
                          className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Track booking
                        </button>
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
                        className="rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        Book another slot
                      </button>
                    </div>
                  </div>
                </div>
              ) : step === "details" && selectedService ? (
                <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[1fr_280px]">
                  <div>
                    <button
                      type="button"
                      onClick={() => setStep("schedule")}
                      className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-blue-600"
                    >
                      <ArrowLeft size={16} />
                      Back to date &amp; time
                    </button>

                    <h3 className="text-xl font-bold text-slate-900">
                      Confirm your details
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      {customerToken && useSignedInAccount
                        ? "Booking directly with your signed-in customer profile."
                        : "No account required — just enter your contact details below."}
                    </p>

                    {customerToken && (
                      <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setUseSignedInAccount(true)}
                          className={`flex-1 rounded-lg px-3 py-2 ${
                            useSignedInAccount
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500"
                          }`}
                        >
                          Use my signed-in account
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseSignedInAccount(false)}
                          className={`flex-1 rounded-lg px-3 py-2 ${
                            !useSignedInAccount
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500"
                          }`}
                        >
                          Book as guest
                        </button>
                      </div>
                    )}

                    <form
                      onSubmit={handleCreateBooking}
                      className="mt-6 space-y-4"
                    >
                      {(!customerToken || !useSignedInAccount) && (
                        <>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                First name *
                              </label>
                              <input
                                required
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                placeholder="Alex"
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                Last name *
                              </label>
                              <input
                                required
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                placeholder="Smith"
                                className={inputClass}
                              />
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                Email
                              </label>
                              <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className={inputClass}
                              />
                              <SpamNote />
                            </div>
                            <div>
                              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                Phone
                              </label>
                              <input
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+264 ..."
                                className={inputClass}
                              />
                            </div>
                          </div>
                        </>
                      )}

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Notes for {provider.business_name} (optional)
                        </label>
                        <textarea
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Any topics, questions, or details to share ahead of time..."
                          className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>

                      <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs leading-5 text-blue-950">
                        <div className="flex items-start gap-2.5">
                          <Info
                            size={16}
                            className="mt-0.5 shrink-0 text-blue-600"
                          />
                          <div className="space-y-1">
                            <p className="font-semibold">
                              Slot reservation &amp; checkout disclaimer
                            </p>
                            <p>
                              Reserving creates your booking immediately and
                              holds this slot.{" "}
                              {hasDeposit
                                ? `You will have ${paymentWindowMinutes} minutes on the next checkout page to submit your ${money(estimatedDeposit, provider.currency)} deposit details${effectiveRule.deposit_type === "FIXED" ? " (fixed deposit for this service)" : effectiveRule.deposit_percent > 0 ? ` (${effectiveRule.deposit_percent}% for this service)` : ""}.`
                                : "No upfront deposit is required — the provider will review and confirm your booking."}{" "}
                              Nothing is uploaded and no money is charged
                              automatically; only your booking status is updated
                              and notifications are sent.
                            </p>
                          </div>
                        </div>
                      </div>

                      {submitError && (
                        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                          {submitError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitPending}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 sm:w-auto"
                      >
                        {submitPending
                          ? "Reserving slot..."
                          : "Reserve booking & go to checkout"}
                        <ArrowRight size={16} />
                      </button>
                    </form>
                  </div>

                  <aside className="h-fit space-y-4 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Summary
                      </p>
                      <p className="mt-3 font-bold text-slate-900">
                        {selectedService.name}
                      </p>
                      <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                        <CalendarDays size={15} className="text-slate-400" />
                        {activeDate}
                      </p>
                      <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-600">
                        <Clock3 size={15} className="text-slate-400" />
                        {chosenTime} – {endTime(chosenTime, effectiveDuration)}{" "}
                        ({effectiveDuration} min)
                      </p>
                      {people > 1 && (
                        <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-600">
                          <Users size={15} className="text-slate-400" />
                          {people} people
                        </p>
                      )}
                      {sessions > 1 && (
                        <p className="mt-1.5 flex gap-2 text-sm text-slate-600">
                          <Repeat
                            size={15}
                            className="mt-0.5 shrink-0 text-slate-400"
                          />
                          Then {sessionDates.slice(1).join(", ")}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
                      {discount && (
                        <>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Full price</span>
                            <span className="text-slate-600">
                              {money(fullPrice, provider.currency)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 text-emerald-700">
                            <span>
                              {discount.name} ({discount.percent}%)
                            </span>
                            <strong className="shrink-0">
                              -{money(discountOff, provider.currency)}
                            </strong>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estimated total</span>
                        <strong className="text-slate-900">
                          {money(estimatedPrice, provider.currency)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">
                          Deposit ({depositShortLabel})
                        </span>
                        <strong className="text-blue-700">
                          {hasDeposit
                            ? money(estimatedDeposit, provider.currency)
                            : "None"}
                        </strong>
                      </div>
                    </div>

                    {hasDeposit && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                        <p className="inline-flex items-center gap-1.5 font-semibold">
                          <Timer size={14} className="text-amber-700" />
                          {paymentWindowMinutes}-minute deposit window
                        </p>
                        <p className="mt-1 text-[11px] leading-4 text-amber-800">
                          Your slot stays reserved while you submit payment on
                          the checkout page.
                        </p>
                      </div>
                    )}

                    {paymentMethods.length > 0 && (
                      <div className="border-t border-slate-200 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Payment options at checkout
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {paymentMethods.map((m) => (
                            <span
                              key={m.id}
                              className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {paymentMethodLabel(m.method_type)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </aside>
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
                            Number(svc.price),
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
                                <span>{svc.duration_minutes} min default</span>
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
                                      className="rounded-full bg-[#FDEAF6] px-2.5 py-1 text-[11px] font-semibold text-[#1E1248]"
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

                    {selectedService?.pricing_type === "HOURLY" && (
                      <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                        <label className="block text-xs font-semibold text-slate-700">
                          Duration (minutes)
                        </label>
                        <div className="mt-2 flex items-center gap-3">
                          <input
                            type="number"
                            min={15}
                            max={1440}
                            step={15}
                            value={durationMinutes}
                            onChange={(e) => {
                              setDurationMinutes(
                                Math.max(15, Number(e.target.value) || 60),
                              );
                              setSelectedTime("");
                            }}
                            className="w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                          <span className="text-xs font-medium text-slate-600">
                            Est. total:{" "}
                            <strong>
                              {money(estimatedPrice, provider.currency)}
                            </strong>
                          </span>
                        </div>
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
                          {activeDate}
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
                            `No available slots on this date for a ${effectiveDuration}-minute appointment. Pick another highlighted date.`}
                        </div>
                      )}

                      {daySchedule.windows.length > 0 && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                          <span>Or custom start time:</span>
                          <input
                            type="time"
                            value={customTime}
                            onChange={(e) => {
                              setCustomTime(e.target.value);
                              setSelectedTime("");
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs outline-none focus:border-blue-500"
                          />
                        </div>
                      )}

                      {sessions > 1 && chosenTime && (
                        <p
                          role="status"
                          className={`mt-4 rounded-xl px-4 py-3 text-xs leading-5 ${tooFewDates ? "bg-amber-50 text-amber-900" : "bg-blue-50 text-blue-900"}`}
                        >
                          {tooFewDates
                            ? `Only ${sessionDates.length} of ${sessions} weekly sessions fit at ${chosenTime}. Pick an earlier date, another time or fewer sessions.`
                            : `Your ${sessions} sessions at ${chosenTime}: ${sessionDates.join(", ")}. Weeks that are closed or taken are skipped.`}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={!selectedService || !chosenTime || tooFewDates}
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
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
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

function Stepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const button =
    "flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-blue-400 disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Fewer: ${label}`}
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
          className={button}
        >
          <Minus size={16} />
        </button>
        <output className="w-9 text-center text-sm font-bold text-slate-900">
          {value}
        </output>
        <button
          type="button"
          aria-label={`More: ${label}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className={button}
        >
          <Plus size={16} />
        </button>
      </span>
    </div>
  );
}
