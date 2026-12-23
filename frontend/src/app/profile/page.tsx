"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Ban,
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CheckCheck,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  Info,
  LogOut,
  PlusCircle,
  Search,
  User,
  UserCog,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  clearCustomerSession,
  getCustomerToken,
  rememberProvider,
  saveCustomerSession,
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
  paymentStatusClass,
  titleCase,
  todayInputValue,
} from "@/lib/format";
import BrandLoader from "@/components/ui/brand-loader";
import PublicNav from "@/components/customer/public-nav";
import ManageProfile from "@/components/customer/manage-profile";
import {
  markTourDone,
  useCustomerTour,
  type ProfileTab,
} from "@/components/customer/customer-tour";
import BookingFlow from "@/components/customer/booking-flow";
import PaymentSubmitCard from "@/components/customer/payment-submit-card";
import CopyButton from "@/components/ui/copy-button";
import PasswordInput from "@/components/ui/password-input";
import AuthLayout, { AuthTabs, AuthTitle, SpamNote } from "@/components/ui/auth-layout";
import VerifyEmailGate from "@/components/ui/verify-email-gate";
import { readCache, writeCache } from "@/lib/swr-cache";
import { useBackendWarmup, warmUpBackend } from "@/lib/server-warmup";
import type {
  Booking,
  BookingTrack,
  CustomerProfileHint,
  Notification,
  PaymentMethodPublic,
} from "@/types/api";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500";

const STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
];

export default function CustomerProfilePage() {
  return (
    <Suspense fallback={<BrandLoader />}>
      <CustomerProfileContent />
    </Suspense>
  );
}

function CustomerProfileContent() {
  const ready = useMountedClient();
  const token = useCustomerToken();
  const hint = useCustomerHint();
  const waiting = hint?.awaiting_verification;
  const verified = waiting === undefined ? undefined : !waiting;
  const recentProviders = useRecentProviders();
  const wakeState = useBackendWarmup();

  useEffect(() => {
    void warmUpBackend();
  }, []);

  // Auth screen state
  const linkedMode =
    useSearchParams().get("mode") === "register" ? "register" : "login";
  const [chosenMode, setAuthMode] = useState<"login" | "register" | null>(null);
  const authMode = chosenMode ?? linkedMode;
  const [authPending, setAuthPending] = useState(false);
  const [authError, setAuthError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");

  // Authenticated portal state
  const [tab, setTab] = useState<ProfileTab>("bookings");
  const { start: startTour, offer: offerTour, demo, overlay } =
    useCustomerTour(setTab);
  const customerEmail = hint?.email ?? "";
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  // Booking list filters & inline actions
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [rescheduleId, setRescheduleId] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");

  const [cancelId, setCancelId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const [trackById, setTrackById] = useState<Record<number, BookingTrack>>({});

  // Payment proof panel per booking
  const [payBookingId, setPayBookingId] = useState<number | null>(null);
  const [payProviderUsername, setPayProviderUsername] = useState("");
  const [payMethods, setPayMethods] = useState<PaymentMethodPublic[]>([]);
  const [loadingPayMethods, setLoadingPayMethods] = useState(false);
  const payRequest = useRef(0);

  // Standalone Track tab
  const [trackRefInput, setTrackRefInput] = useState("");
  const [standaloneTrack, setStandaloneTrack] = useState<BookingTrack | null>(
    null,
  );
  const [standaloneTrackError, setStandaloneTrackError] = useState("");
  const [standaloneTrackPending, setStandaloneTrackPending] = useState(false);

  const loadPortalData = useCallback(async (activeToken: string) => {
    const cacheKey = `customer_portal:${activeToken.slice(-16)}`;
    const cached = readCache<{
      bookings: Booking[];
      notifications: Notification[];
    }>(cacheKey);
    if (cached) {
      setBookings(cached.bookings);
      setNotifications(cached.notifications);
    } else {
      setLoadingData(true);
    }
    setDataError("");
    try {
      const [myBookings, myNotifications] = await Promise.all([
        api.customerBookings(activeToken),
        api.customerNotifications(activeToken),
      ]);
      writeCache(cacheKey, {
        bookings: myBookings,
        notifications: myNotifications,
      });
      setBookings(myBookings);
      setNotifications(myNotifications);
    } catch (caught) {
      if (
        caught instanceof ApiError &&
        (caught.status === 401 || caught.status === 403)
      ) {
        clearCustomerSession();
        return;
      }
      if (!cached) {
        setDataError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load your bookings and notifications.",
        );
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const checkAccount = useCallback(async () => {
    if (!token) return;
    try {
      const account = await api.customerMe(token);
      if (getCustomerToken() === token) saveCustomerSession(token, account);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        clearCustomerSession();
        return;
      }
      throw caught;
    }
  }, [token]);

  useEffect(() => {
    if (!token || verified) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      checkAccount().catch(() => {
        if (active) timer = setTimeout(run, 5000);
      });
    };
    run();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, verified, checkAccount]);

  useEffect(() => {
    if (!token || !verified) return;
    let active = true;
    const cacheKey = `customer_portal:${token.slice(-16)}`;
    const cached = readCache<{
      bookings: Booking[];
      notifications: Notification[];
    }>(cacheKey);
    if (cached) {
      Promise.resolve().then(() => {
        if (!active) return;
        setBookings(cached.bookings);
        setNotifications(cached.notifications);
      });
    } else {
      Promise.resolve().then(() => {
        if (active) setLoadingData(true);
      });
    }
    Promise.all([api.customerBookings(token), api.customerNotifications(token)])
      .then(([myBookings, myNotifications]) => {
        if (!active) return;
        writeCache(cacheKey, {
          bookings: myBookings,
          notifications: myNotifications,
        });
        setBookings(myBookings);
        setNotifications(myNotifications);
        setDataError("");
        if (myBookings.length === 0) offerTour(customerEmail);
      })
      .catch((caught) => {
        if (!active) return;
        if (
          caught instanceof ApiError &&
          (caught.status === 401 || caught.status === 403)
        ) {
          clearCustomerSession();
          return;
        }
        if (!cached) {
          setDataError(
            caught instanceof ApiError
              ? caught.message
              : "Could not load your bookings and notifications.",
          );
        }
      })
      .finally(() => setLoadingData(false));
    return () => {
      active = false;
    };
  }, [token, verified, customerEmail, offerTour]);

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthPending(true);
    setAuthError("");

    try {
      const cleanEmail = email.trim();
      const response =
        authMode === "login"
          ? await api.loginCustomer({ email: cleanEmail, password })
          : await api.registerCustomer({
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              email: cleanEmail,
              password,
              phone: phone.trim() || null,
            });

      const nextHint: CustomerProfileHint =
        authMode === "register"
          ? {
              email: cleanEmail,
              first_name: firstName.trim(),
              last_name: lastName.trim(),
              phone: phone.trim() || null,
              awaiting_verification: true,
            }
          : { email: cleanEmail };

      saveCustomerSession(response.access_token, nextHint);
    } catch (caught) {
      setAuthError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reach the BookIt API. Please try again.",
      );
    } finally {
      setAuthPending(false);
    }
  }

  function handleLogout() {
    clearCustomerSession();
    setBookings([]);
    setNotifications([]);
    setActionMessage("");
    setDataError("");
  }

  async function handleReschedule(
    event: React.FormEvent<HTMLFormElement>,
    bookingId: number,
  ) {
    event.preventDefault();
    if (!token) return;
    setDataError("");
    setActionMessage("");
    try {
      const res = await api.customerRescheduleBooking(
        token,
        bookingId,
        rescheduleDate,
        rescheduleTime,
      );
      setRescheduleId(null);
      setActionMessage(
        `Booking ${res.reference} rescheduled to ${res.date} at ${clock(res.start_time)}.`,
      );
      await loadPortalData(token);
    } catch (caught) {
      setDataError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reschedule booking.",
      );
    }
  }

  async function handleCancel(
    event: React.FormEvent<HTMLFormElement>,
    bookingId: number,
  ) {
    event.preventDefault();
    if (!token) return;
    setDataError("");
    setActionMessage("");
    try {
      const res = await api.customerCancelBooking(
        token,
        bookingId,
        cancelReason.trim(),
      );
      setCancelId(null);
      setCancelReason("");
      setActionMessage(`Booking ${res.reference} was cancelled.`);
      await loadPortalData(token);
    } catch (caught) {
      setDataError(
        caught instanceof ApiError
          ? caught.message
          : "Could not cancel booking.",
      );
    }
  }

  async function loadTrackInfo(booking: Booking) {
    setDataError("");
    try {
      const info = await api.trackBooking(booking.reference);
      setTrackById((prev) => ({ ...prev, [booking.id]: info }));
    } catch (caught) {
      setDataError(
        caught instanceof ApiError
          ? caught.message
          : "Could not load booking details.",
      );
    }
  }

  async function loadMethodsForPayment(username: string) {
    const clean = username.trim().replace(/^@/, "").toLowerCase();
    if (!clean) return;
    const request = ++payRequest.current;
    setLoadingPayMethods(true);
    setDataError("");
    try {
      const methods = await api.publicPaymentMethods(clean);
      if (request !== payRequest.current) return;
      setPayMethods(methods);
      rememberProvider(clean);
    } catch (caught) {
      if (request !== payRequest.current) return;
      setPayMethods([]);
      setDataError(
        caught instanceof ApiError
          ? caught.message
          : "Could not load payment methods for that provider.",
      );
    } finally {
      if (request === payRequest.current) setLoadingPayMethods(false);
    }
  }

  async function markNotificationRead(id: number) {
    if (!token) return;
    setNotifications((curr) =>
      curr.map((item) => (item.id === id ? { ...item, is_read: true } : item)),
    );
    try {
      await api.markCustomerNotificationRead(token, id);
    } catch {
      setNotifications((curr) =>
        curr.map((item) =>
          item.id === id ? { ...item, is_read: false } : item,
        ),
      );
    }
  }

  async function handleNotificationClick(notification: Notification) {
    if (!notification.is_read) {
      void markNotificationRead(notification.id);
    }

    const text = `${notification.title} ${notification.message}`;
    const refMatch = text.match(/\bBK-[A-Z0-9]+\b/i);
    const matchedRef = refMatch ? refMatch[0].toUpperCase() : null;
    const isPaymentNote =
      notification.notification_type === "PAYMENT" ||
      /\b(payment|deposit|refund|pay)\b/i.test(text);

    if (matchedRef) {
      const matchedBooking = bookings.find(
        (b) => b.reference.toUpperCase() === matchedRef,
      );
      if (matchedBooking) {
        setStatusFilter("ALL");
        setSearch(matchedBooking.reference);
        setTab("bookings");
        const payable =
          (matchedBooking.status === "PENDING_PAYMENT" ||
            matchedBooking.status === "CONFIRMED") &&
          matchedBooking.payment_status !== "PAID";
        setPayBookingId(isPaymentNote && payable ? matchedBooking.id : null);
        setPayMethods([]);
        if (isPaymentNote && payable && matchedBooking.provider_username)
          void loadMethodsForPayment(matchedBooking.provider_username);
        return;
      }

      setTrackRefInput(matchedRef);
      setTab("track");
      setStandaloneTrackPending(true);
      setStandaloneTrackError("");
      try {
        const tracked = await api.trackBooking(matchedRef);
        setStandaloneTrack(tracked);
      } catch (caught) {
        setStandaloneTrack(null);
        setStandaloneTrackError(
          caught instanceof ApiError
            ? caught.message
            : "Booking reference not found.",
        );
      } finally {
        setStandaloneTrackPending(false);
      }
      return;
    }

    setSearch("");
    setStatusFilter(isPaymentNote ? "PENDING_PAYMENT" : "ALL");
    setTab("bookings");
  }

  async function markAllNotificationsRead() {
    if (!token) return;
    const unread = notifications.filter((item) => !item.is_read);
    setNotifications((curr) =>
      curr.map((item) => ({ ...item, is_read: true })),
    );
    await Promise.all(
      unread.map((item) =>
        api.markCustomerNotificationRead(token, item.id).catch(() => null),
      ),
    );
  }

  async function lookupStandaloneTrack(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    const clean = trackRefInput.trim().toUpperCase();
    if (!clean) return;
    setStandaloneTrackPending(true);
    setStandaloneTrackError("");
    try {
      const data = await api.trackBooking(clean);
      setStandaloneTrack(data);
    } catch (caught) {
      setStandaloneTrack(null);
      setStandaloneTrackError(
        caught instanceof ApiError
          ? caught.message
          : "Booking reference not found.",
      );
    } finally {
      setStandaloneTrackPending(false);
    }
  }

  const customerLabel = useMemo(() => {
    if (!hint) return null;
    const full = [hint.first_name, hint.last_name].filter(Boolean).join(" ");
    return full || hint.email;
  }, [hint]);

  const filteredBookings = useMemo(() => {
    const term = search.toLowerCase();
    return bookings.filter((booking) => {
      const matchesSearch =
        booking.reference.toLowerCase().includes(term) ||
        booking.service_name.toLowerCase().includes(term) ||
        (booking.notes ?? "").toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === "ALL" || booking.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [bookings, search, statusFilter]);

  const unreadCount = notifications.filter((item) => !item.is_read).length;
  const awaitingPaymentCount = bookings.filter(
    (b) => b.status === "PENDING_PAYMENT",
  ).length;

  if (!ready) {
    return <BrandLoader />;
  }

  const today = todayInputValue();
  const upcomingCount = bookings.filter(
    (b) =>
      b.date >= today &&
      (b.status === "PENDING_PAYMENT" ||
        b.status === "PENDING_CONFIRMATION" ||
        b.status === "CONFIRMED"),
  ).length;

  if (!token) {
    return (
      <AuthLayout
        eyebrow="Your bookings"
        heading="Everything you booked, in one place."
        points={[
          { Icon: CalendarDays, text: "See every appointment" },
          { Icon: CalendarClock, text: "Reschedule or cancel" },
          { Icon: CreditCard, text: "Pay deposits" },
          { Icon: Bell, text: "Get booking alerts" },
        ]}
      >
        <AuthTitle
          Icon={User}
          label="Customer profile"
          title={
            authMode === "login"
              ? "Sign in to your profile"
              : "Create a customer account"
          }
          text={
            authMode === "login"
              ? "See your appointments, make changes, pay deposits and read notifications in one place."
              : "We will email you a link to confirm your address before your profile opens."
          }
        />
        <AuthTabs
          options={[
            { id: "login", label: "Sign in" },
            { id: "register", label: "Register" },
          ]}
          value={authMode}
          onChange={(mode) => {
            setAuthMode(mode);
            setAuthError("");
          }}
        />

        <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
          {authMode === "register" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  First name
                </label>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Last name
                </label>
                <input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
            />
            {authMode === "register" && <SpamNote />}
          </div>

          {authMode === "register" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Phone (optional)
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={fieldClass}
              />
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-700">
                Password
              </label>
              {authMode === "login" && (
                <Link
                  href="/forgot-password?role=customer"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <PasswordInput
              value={password}
              onChange={setPassword}
              required
              minLength={authMode === "register" ? 8 : undefined}
              autoComplete={
                authMode === "login" ? "current-password" : "new-password"
              }
            />
          </div>

          {authError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authPending}
            className="w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {authPending
              ? "Please wait..."
              : authMode === "login"
                ? "Sign in"
                : "Create customer account"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
          Don&apos;t want an account?{" "}
          <Link
            href="/book"
            className="font-semibold text-blue-600 hover:underline"
          >
            Book without signing in →
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (verified === undefined) {
    return <BrandLoader />;
  }

  if (!verified) {
    return (
      <VerifyEmailGate
        role="customer"
        email={hint?.email ?? ""}
        onCheck={checkAccount}
        onChangeEmail={async (nextEmail) => {
          await api.updateCustomer(token, { email: nextEmail });
          await checkAccount();
        }}
        onSignOut={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {overlay}
      <PublicNav customerSignedIn={true} customerLabel={customerLabel} />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:space-y-7 sm:px-6 sm:py-10">
        {wakeState === "waking" && (
          <div className="flex items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs font-medium text-blue-800">
            <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
            <span>
              Server is waking up in the background — showing cached profile
              data while syncing live updates.
            </span>
          </div>
        )}
        {/* Profile Header */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-lg font-bold text-white">
              {(hint?.first_name?.[0] ?? hint?.email?.[0] ?? "C").toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Customer profile
              </p>
              <h1 className="mt-0.5 truncate text-xl font-bold text-slate-900 sm:text-2xl">
                {customerLabel || "Welcome back"}
              </h1>
              {hint?.email && (
                <p className="truncate text-xs text-slate-500">
                  {hint.email}
                  {hint.phone ? ` · ${hint.phone}` : ""}
                </p>
              )}
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto sm:gap-3">
            <button
              type="button"
              onClick={() => setTab("book")}
              className="inline-flex basis-full sm:basis-auto whitespace-nowrap items-center justify-center gap-2 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:flex-initial"
            >
              <PlusCircle size={16} />
              New booking
            </button>
            <button
              type="button"
              onClick={() => startTour(customerEmail)}
              className="inline-flex flex-1 whitespace-nowrap items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:flex-initial"
            >
              <Compass size={16} />
              Take the tour
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex flex-1 whitespace-nowrap items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:flex-initial"
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </section>

        {/* Summary stats */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-medium text-slate-500">Total bookings</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {bookings.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-medium text-slate-500">Upcoming</p>
            <p className="mt-2 text-2xl font-bold text-blue-600">
              {upcomingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Awaiting payment
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-600">
              {awaitingPaymentCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Unread notifications
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {unreadCount}
            </p>
          </div>
        </section>

        {/* Navigation tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3 sm:flex sm:flex-wrap sm:pb-1">
          {[
            {
              id: "bookings" as const,
              label: `My Bookings (${bookings.length})`,
              icon: CalendarDays,
            },
            {
              id: "book" as const,
              label: "Book a Service",
              icon: PlusCircle,
            },
            {
              id: "notifications" as const,
              label:
                unreadCount > 0
                  ? `Notifications (${unreadCount})`
                  : "Notifications",
              icon: Bell,
            },
            {
              id: "track" as const,
              label: "Track by Reference",
              icon: Search,
            },
            {
              id: "manage" as const,
              label: "Manage profile",
              icon: UserCog,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition last:col-span-2 sm:justify-start sm:gap-2 sm:px-4 sm:text-sm ${
                  active
                    ? "bg-blue-600 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon size={15} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {actionMessage && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {actionMessage}
          </p>
        )}
        {dataError && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {dataError}
          </p>
        )}

        {tab === "manage" && (
          <ManageProfile
            token={token}
            onSaved={(account, newToken) => {
              markTourDone(account.email);
              saveCustomerSession(newToken ?? token, account);
            }}
          />
        )}

        {/* TAB 1: MY BOOKINGS */}
        {tab === "bookings" && (
          <section className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  size={18}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search reference, service, or notes..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="ALL">All statuses</option>
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {titleCase(st)}
                  </option>
                ))}
              </select>
            </div>

            {loadingData && !demo ? (
              <BrandLoader inline />
            ) : filteredBookings.length === 0 && !demo ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <CalendarDays size={30} className="mx-auto text-slate-300" />
                <p className="mt-3 font-semibold text-slate-800">
                  No bookings found
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Book an appointment directly from your profile using the Book
                  a Service tab.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("book")}
                  className="mt-4 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Book a service
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {(demo
                  ? [demo, ...filteredBookings]
                  : filteredBookings
                ).map((booking) => {
                  const isDemo = booking === demo;
                  const canReschedule =
                    booking.status === "PENDING_CONFIRMATION" ||
                    booking.status === "CONFIRMED";
                  const canCancel =
                    booking.status === "PENDING_PAYMENT" ||
                    booking.status === "PENDING_CONFIRMATION" ||
                    booking.status === "CONFIRMED";
                  const canPay =
                    (booking.status === "PENDING_PAYMENT" ||
                      booking.status === "CONFIRMED") &&
                    booking.payment_status !== "PAID" &&
                    !booking.series_reference;
                  const trackDetail = trackById[booking.id];

                  return (
                    <div
                      key={booking.id}
                      inert={isDemo}
                      data-tour={isDemo ? "customer-demo" : undefined}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold uppercase tracking-wider text-blue-600">
                              {booking.reference}
                            </span>
                            <CopyButton value={booking.reference} />
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${bookingStatusClass(booking.status)}`}
                            >
                              {titleCase(booking.status)}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${paymentStatusClass(booking.payment_status)}`}
                            >
                              {titleCase(booking.payment_status)}
                            </span>
                          </div>
                          <h3 className="mt-2 text-lg font-bold text-slate-900">
                            {booking.service_name}
                          </h3>
                          {bookingExtras(booking) && (
                            <p className="mt-0.5 text-xs font-semibold text-blue-700">
                              {bookingExtras(booking)}
                            </p>
                          )}
                          {trackDetail && (
                            <p className="mt-0.5 text-xs font-medium text-slate-500">
                              Provider: {trackDetail.provider_name}
                            </p>
                          )}
                          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays
                                size={14}
                                className="text-slate-400"
                              />
                              {booking.date}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock size={14} className="text-slate-400" />
                              {clock(booking.start_time)} –{" "}
                              {endTime(
                                booking.start_time,
                                booking.duration_minutes,
                              )}{" "}
                              ({booking.duration_minutes} min)
                            </span>
                          </div>
                          {booking.notes && (
                            <p className="mt-2 text-xs text-slate-500">
                              Note: {booking.notes}
                            </p>
                          )}
                          {booking.expires_at &&
                            booking.status === "PENDING_PAYMENT" && (
                              <p className="mt-2 text-xs font-medium text-amber-700">
                                Payment window ends:{" "}
                                {formatWhen(booking.expires_at)}
                              </p>
                            )}
                        </div>

                        <div className="sm:text-right">
                          <p className="text-lg font-bold text-slate-900">
                            {booking.series_reference
                              ? "Included"
                              : money(booking.total_price, booking.currency)}
                          </p>
                          {booking.series_reference && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              Paid with {booking.series_reference}
                            </p>
                          )}
                          {booking.discount_name && (
                            <p className="mt-0.5 text-xs font-medium text-emerald-700">
                              {booking.discount_name}, saved{" "}
                              {money(
                                booking.discount_amount ?? 0,
                                booking.currency,
                              )}
                            </p>
                          )}
                          {Number(booking.deposit_required) > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              Deposit:{" "}
                              {money(
                                booking.deposit_required,
                                booking.currency,
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        data-tour={isDemo ? "customer-demo-actions" : undefined}
                        className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4"
                      >
                        <a
                          href={api.bookingCalendarUrl(booking.reference)}
                          download={`${booking.reference}.ics`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:py-2"
                        >
                          <CalendarPlus size={14} />
                          Calendar (.ics)
                        </a>

                        <button
                          type="button"
                          onClick={() => loadTrackInfo(booking)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:py-2"
                        >
                          <Info size={14} />
                          {trackDetail ? "Refresh status" : "Provider info"}
                        </button>

                        {canPay && (
                          <>
                            <Link
                              href={`/book/checkout/${encodeURIComponent(booking.reference)}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 sm:py-2"
                            >
                              <CreditCard size={14} />
                              Checkout &amp; Pay
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                const opening = payBookingId !== booking.id;
                                setPayBookingId(opening ? booking.id : null);
                                setPayMethods([]);
                                if (opening && booking.provider_username)
                                  loadMethodsForPayment(
                                    booking.provider_username,
                                  );
                                setRescheduleId(null);
                                setCancelId(null);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 sm:py-2"
                            >
                              Quick pay here
                            </button>
                          </>
                        )}

                        {canReschedule && (
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleId(
                                rescheduleId === booking.id ? null : booking.id,
                              );
                              setRescheduleDate(booking.date);
                              setRescheduleTime(clock(booking.start_time));
                              setCancelId(null);
                              setPayBookingId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 sm:py-2"
                          >
                            <CalendarClock size={14} />
                            Reschedule
                          </button>
                        )}

                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelId(
                                cancelId === booking.id ? null : booking.id,
                              );
                              setCancelReason("");
                              setRescheduleId(null);
                              setPayBookingId(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 sm:py-2"
                          >
                            <Ban size={14} />
                            Cancel
                          </button>
                        )}
                      </div>

                      {rescheduleId === booking.id && (
                        <form
                          onSubmit={(e) => handleReschedule(e, booking.id)}
                          className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3"
                        >
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              New date
                            </label>
                            <input
                              type="date"
                              required
                              value={rescheduleDate}
                              onChange={(e) =>
                                setRescheduleDate(e.target.value)
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              New start time
                            </label>
                            <input
                              type="time"
                              required
                              value={rescheduleTime}
                              onChange={(e) =>
                                setRescheduleTime(e.target.value)
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="flex items-end gap-2">
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              Save new time
                            </button>
                            <button
                              type="button"
                              onClick={() => setRescheduleId(null)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-200"
                            >
                              Close
                            </button>
                          </div>
                        </form>
                      )}

                      {cancelId === booking.id && (
                        <form
                          onSubmit={(e) => handleCancel(e, booking.id)}
                          className="mt-4 flex flex-col gap-3 rounded-xl bg-red-50/70 p-4 sm:flex-row sm:items-end"
                        >
                          <div className="flex-1">
                            {(booking.session_count ?? 1) > 1 && (
                              <p className="mb-2 text-xs font-semibold text-red-900">
                                {booking.series_reference
                                  ? "Only this session is cancelled. The price of your plan stays the same."
                                  : "This is the first session, so cancelling it cancels the rest too."}
                              </p>
                            )}
                            <label className="mb-1 block text-xs font-medium text-red-900">
                              Cancellation reason (optional)
                            </label>
                            <input
                              value={cancelReason}
                              onChange={(e) => setCancelReason(e.target.value)}
                              placeholder="Let the provider know why..."
                              className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Confirm cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => setCancelId(null)}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600"
                            >
                              Keep booking
                            </button>
                          </div>
                        </form>
                      )}

                      {payBookingId === booking.id && (
                        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                          {loadingPayMethods && (
                            <p className="text-xs text-slate-500">
                              Loading payment details...
                            </p>
                          )}
                          {!booking.provider_username && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              loadMethodsForPayment(payProviderUsername);
                            }}
                            className="flex flex-col gap-2 sm:flex-row sm:items-end"
                          >
                            <div className="flex-1">
                              <label className="mb-1 block text-xs font-medium text-slate-600">
                                Enter provider @username to load payment methods
                              </label>
                              <input
                                required
                                value={payProviderUsername}
                                onChange={(e) =>
                                  setPayProviderUsername(e.target.value)
                                }
                                placeholder="e.g. northstar_learning"
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={loadingPayMethods}
                              className="rounded-full bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                              {loadingPayMethods
                                ? "Loading..."
                                : "Load bank details"}
                            </button>
                          </form>
                          )}

                          {!booking.provider_username && recentProviders.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-slate-400">
                                Recent:
                              </span>
                              {recentProviders.map((u) => (
                                <button
                                  key={u}
                                  type="button"
                                  onClick={() => {
                                    setPayProviderUsername(u);
                                    loadMethodsForPayment(u);
                                  }}
                                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200"
                                >
                                  @{u}
                                </button>
                              ))}
                            </div>
                          )}

                          {payMethods.length > 0 && (
                            <PaymentSubmitCard
                              bookingReference={booking.reference}
                              currency={booking.currency}
                              defaultAmount={
                                Number(booking.deposit_required) > 0
                                  ? Number(booking.deposit_required)
                                  : Number(booking.total_price)
                              }
                              depositRequired={Number(booking.deposit_required)}
                              methods={payMethods}
                              onSubmitted={() => loadPortalData(token)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: BOOK A SERVICE AS AUTHENTICATED CUSTOMER */}
        {tab === "book" && (
          <section>
            <BookingFlow
              embeddedInProfile={true}
              onBooked={() => {
                loadPortalData(token);
              }}
            />
          </section>
        )}

        {/* TAB 3: NOTIFICATIONS */}
        {tab === "notifications" && (
          <section
            data-tour="customer-notifications"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Notifications
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {unreadCount} unread alert(s)
                </p>
              </div>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-40"
              >
                <CheckCheck size={15} />
                Mark all read
              </button>
            </div>

            {notifications.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Bell size={26} className="mx-auto text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  You&apos;re all caught up
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Booking confirmations, reschedules, and payment updates will
                  appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleNotificationClick(item)}
                    className={`flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-slate-50 sm:px-6 ${
                      item.is_read ? "bg-white" : "bg-blue-50/50"
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                      {item.notification_type === "PAYMENT" ? (
                        <CreditCard size={17} />
                      ) : (
                        <CalendarClock size={17} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {formatWhen(item.created_at)}
                      </p>
                    </div>
                    <div className="mt-1 flex shrink-0 items-center gap-1.5">
                      {!item.is_read && (
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                      )}
                      <ChevronRight size={15} className="text-slate-300" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: TRACK ANY BOOKING BY REFERENCE */}
        {tab === "track" && (
          <section
            data-tour="customer-track"
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Track any booking reference
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Check status or download a calendar invite for any booking,
                including past guest bookings.
              </p>
            </div>

            <form
              onSubmit={lookupStandaloneTrack}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <input
                value={trackRefInput}
                onChange={(e) => setTrackRefInput(e.target.value)}
                placeholder="e.g. BK-8F29A1B3C4"
                className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm uppercase outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={standaloneTrackPending}
                className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {standaloneTrackPending ? "Looking up..." : "Track booking"}
              </button>
            </form>

            {standaloneTrackError && (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {standaloneTrackError}
              </p>
            )}

            {standaloneTrack && (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-bold text-blue-600">
                        {standaloneTrack.reference}
                      </p>
                      <CopyButton
                        value={standaloneTrack.reference}
                        label="Copy reference"
                      />
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      {standaloneTrack.service_name}
                    </h3>
                    <p className="text-sm text-slate-600">
                      with {standaloneTrack.provider_name}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${bookingStatusClass(standaloneTrack.status)}`}
                    >
                      {titleCase(standaloneTrack.status)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentStatusClass(standaloneTrack.payment_status)}`}
                    >
                      {titleCase(standaloneTrack.payment_status)}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-slate-700">
                  {standaloneTrack.date} · {clock(standaloneTrack.start_time)} –{" "}
                  {endTime(
                    standaloneTrack.start_time,
                    standaloneTrack.duration_minutes,
                  )}{" "}
                  · Total:{" "}
                  <strong>
                    {money(
                      standaloneTrack.total_price,
                      standaloneTrack.currency,
                    )}
                  </strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={api.bookingCalendarUrl(standaloneTrack.reference)}
                    download={`${standaloneTrack.reference}.ics`}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarPlus size={14} />
                    Add to calendar (.ics)
                  </a>
                  <Link
                    href={`/book/checkout/${encodeURIComponent(standaloneTrack.reference)}`}
                    className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <CreditCard size={14} />
                    Open checkout page
                  </Link>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
