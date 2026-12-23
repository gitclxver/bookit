"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Ban,
  Banknote,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  CreditCard,
  Plus,
  Search,
  X,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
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
import { useAuth } from "@/components/dashboard/auth-provider";
import { DEMO_BOOKING_ID, useTour } from "@/components/dashboard/tour";
import { SpamNote } from "@/components/ui/auth-layout";
import BrandLoader from "@/components/ui/brand-loader";
import ConfirmDialog, { type ConfirmTone } from "@/components/ui/confirm-dialog";
import CopyButton from "@/components/ui/copy-button";
import DurationInput from "@/components/ui/duration-input";
import Modal from "@/components/ui/modal";
import type { Booking, Service } from "@/types/api";
import { TextArea, TextInput } from "@/components/ui/text-input";
import Select from "@/components/ui/select";
import NumberInput from "@/components/ui/number-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

type Filter = "upcoming" | "confirm" | "past" | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "confirm", label: "To confirm" },
  { id: "past", label: "Past" },
  { id: "all", label: "All" },
];

const SHORT_STATUS: Record<string, string> = {
  PENDING_PAYMENT: "Awaiting deposit",
  PENDING_CONFIRMATION: "To confirm",
  CONFIRMED: "Confirmed",
  COMPLETED: "Done",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
};

const PRIMARY_ACTION =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60";
const SMALL_ACTION =
  "inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50";
const DANGER_ACTION =
  "inline-flex items-center gap-1.5 rounded-full bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100";

const balanceOf = (booking: Booking) =>
  ["CANCELLED", "REJECTED"].includes(booking.status)
    ? 0
    : Math.max(
        0,
        Number(booking.total_price) - Number(booking.amount_paid ?? 0),
      );

type ConfirmState = {
  title: string;
  description: string;
  confirmLabel: string;
  tone: ConfirmTone;
  inputLabel?: string;
  inputPlaceholder?: string;
  onConfirm: (reason: string) => Promise<void>;
} | null;

export default function BookingsPage() {
  const router = useRouter();
  const { token, provider } = useAuth();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState("");
  const params = useSearchParams();
  const linkedRef = params.get("ref") ?? "";
  const { withDemo } = useTour();
  const [search, setSearch] = useState(linkedRef);
  const [filter, setFilter] = useState<Filter>(
    linkedRef ? "all" : params.get("show") === "confirm" ? "confirm" : "upcoming",
  );
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createPending, setCreatePending] = useState(false);
  const [createError, setCreateError] = useState("");

  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(
    null,
  );
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");
  const [reschedulePending, setReschedulePending] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");

  const [cashTarget, setCashTarget] = useState<Booking | null>(null);
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashPending, setCashPending] = useState(false);
  const [cashError, setCashError] = useState("");

  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmPending, setConfirmPending] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [duration, setDuration] = useState(60);
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    const [nextBookings, nextServices] = await Promise.all([
      api.bookings(token),
      api.services(token),
    ]);
    setBookings(nextBookings);
    setServices(nextServices);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([api.bookings(token), api.services(token)])
      .then(([nextBookings, nextServices]) => {
        if (!active) return;
        setBookings(nextBookings);
        setServices(nextServices);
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

  const activeServices = services.filter((service) => service.is_active);
  const selectedService = activeServices.find(
    (service) => String(service.id) === serviceId,
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const today = todayInputValue();
    const isOver = (b: Booking) =>
      b.date < today ||
      ["COMPLETED", "CANCELLED", "REJECTED"].includes(b.status);
    return withDemo(bookings ?? [])
      .filter((booking) => {
        const matchesSearch =
          booking.reference.toLowerCase().includes(term) ||
          booking.service_name.toLowerCase().includes(term) ||
          (booking.customer_name ?? "").toLowerCase().includes(term) ||
          (booking.notes ?? "").toLowerCase().includes(term);
        const matchesFilter =
          filter === "all" ||
          (filter === "confirm"
            ? booking.status === "PENDING_CONFIRMATION" &&
              !booking.series_reference
            : isOver(booking) === (filter === "past"));
        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => {
        const order = `${a.date} ${a.start_time}`.localeCompare(
          `${b.date} ${b.start_time}`,
        );
        return filter === "past" || filter === "all" ? -order : order;
      });
  }, [bookings, search, filter, withDemo]);

  function openCreateModal() {
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setServiceId("");
    setDate(todayInputValue());
    setStartTime("09:00");
    setDuration(60);
    setNotes("");
    setCreateError("");
    setShowCreate(true);
  }

  function openRescheduleModal(booking: Booking) {
    setRescheduleTarget(booking);
    setRescheduleDate(booking.date);
    setRescheduleTime(clock(booking.start_time));
    setRescheduleError("");
  }

  function openCashModal(booking: Booking) {
    setCashTarget(booking);
    setCashAmount(balanceOf(booking).toFixed(2));
    setCashNote("");
    setCashError("");
  }

  async function handleCash(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !cashTarget) return;
    setCashPending(true);
    setCashError("");
    try {
      await api.recordCash(
        token,
        cashTarget.id,
        Number(cashAmount),
        cashNote.trim(),
      );
      setCashTarget(null);
    } catch (caught) {
      setCashError(
        caught instanceof ApiError
          ? caught.message
          : "Could not record the cash payment.",
      );
      return;
    } finally {
      setCashPending(false);
    }
    await load().catch(() =>
      setError("Cash recorded. Refresh the page to see it."),
    );
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!provider || !selectedService) return;
    setCreatePending(true);
    setCreateError("");
    try {
      await api.createBooking(
        provider.username,
        {
          service_id: selectedService.id,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          appointment_date: date,
          start_time: startTime,
          duration_minutes: duration,
          notes: notes.trim() || null,
        },
        crypto.randomUUID(),
        token ?? undefined,
      );
      await load();
      setShowCreate(false);
    } catch (caught) {
      setCreateError(
        caught instanceof ApiError
          ? caught.message
          : "Could not create the booking.",
      );
    } finally {
      setCreatePending(false);
    }
  }

  async function handleReschedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !rescheduleTarget) return;
    setReschedulePending(true);
    setRescheduleError("");
    try {
      await api.rescheduleBooking(
        token,
        rescheduleTarget.id,
        rescheduleDate,
        rescheduleTime,
      );
      await load();
      setRescheduleTarget(null);
    } catch (caught) {
      setRescheduleError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reschedule the booking.",
      );
    } finally {
      setReschedulePending(false);
    }
  }

  function promptStatusChange(
    booking: Booking,
    status: "CONFIRMED" | "REJECTED" | "COMPLETED",
  ) {
    if (!token) return;

    if (
      status === "CONFIRMED" &&
      Number(booking.deposit_required) > 0 &&
      !booking.pay_in_cash &&
      !["DEPOSIT_PAID", "PARTIALLY_PAID", "PAID"].includes(
        booking.payment_status,
      )
    ) {
      setConfirmState({
        title: `Verify deposit before confirming ${booking.reference}`,
        description: `This booking requires a ${money(booking.deposit_required, booking.currency)} deposit (payment status: ${titleCase(booking.payment_status)}). Verify the customer's deposit in Payments once received, or ask them to open their booking and choose how to pay.`,
        confirmLabel: "Go to Payments",
        tone: "warning",
        onConfirm: async () => {
          router.push("/dashboard/payments");
        },
      });
      return;
    }

    const config = {
      CONFIRMED: {
        title: `Confirm booking ${booking.reference}?`,
        description: `Confirm ${booking.service_name} on ${booking.date} at ${clock(booking.start_time)}. This updates the booking status and notifies the customer.${(booking.session_count ?? 1) > 1 ? ` All ${booking.session_count} sessions are confirmed together.` : ""}`,
        confirmLabel: "Confirm booking",
        tone: "success" as ConfirmTone,
      },
      REJECTED: {
        title: `Reject booking ${booking.reference}?`,
        description: `Rejecting frees the slot for ${booking.service_name} on ${booking.date} and notifies the customer.${(booking.session_count ?? 1) > 1 ? ` All ${booking.session_count} sessions are rejected together.` : ""}`,
        confirmLabel: "Reject booking",
        tone: "danger" as ConfirmTone,
      },
      COMPLETED: {
        title: `Mark ${booking.reference} completed?`,
        description: `This marks ${booking.service_name} on ${booking.date} as completed and updates the customer's status.`,
        confirmLabel: "Mark completed",
        tone: "primary" as ConfirmTone,
      },
    }[status];

    setConfirmState({
      ...config,
      onConfirm: async () => {
        await api.updateBookingStatus(token, booking.id, status);
        await load();
      },
    });
  }

  function promptCancelBooking(booking: Booking) {
    if (!token) return;
    setConfirmState({
      title: `Cancel booking ${booking.reference}?`,
      description: `Cancelling frees the ${booking.date} ${clock(booking.start_time)} slot and notifies the customer.${
        (booking.session_count ?? 1) < 2
          ? ""
          : booking.series_reference
            ? " Only this session is cancelled, and the price stays the same."
            : " This is the first session, so the rest are cancelled too."
      }`,
      confirmLabel: "Cancel booking",
      tone: "danger",
      inputLabel: "Cancellation reason (optional)",
      inputPlaceholder: "Let the customer know why this booking was cancelled",
      onConfirm: async (reason) => {
        await api.cancelBooking(token, booking.id, reason.trim());
        await load();
      },
    });
  }

  async function executeConfirm(reason: string) {
    if (!confirmState) return;
    setConfirmPending(true);
    setError("");
    try {
      await confirmState.onConfirm(reason);
      setConfirmState(null);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "The booking could not be updated.",
      );
      setConfirmState(null);
    } finally {
      setConfirmPending(false);
    }
  }

  if (!provider || !token || bookings === null) {
    return <BrandLoader inline />;
  }

  const now = new Date();

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl lg:text-3xl">
          Bookings
        </h1>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 sm:px-5"
        >
          <Plus size={17} />
          New booking
        </button>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-1 rounded-full border border-slate-200 bg-surface p-1 text-[13px] font-semibold sm:w-fit sm:text-sm">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 transition sm:px-4 ${filter === id ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative lg:w-72">
          <Search
            size={17}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            aria-label="Search bookings"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, service or reference"
            className="w-full rounded-full border border-slate-200 bg-surface py-2.5 pl-11 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <ul className="grid grid-cols-1 items-start gap-2.5 2xl:grid-cols-2 2xl:gap-4">
        {filtered.map((booking) => {
          const demo = booking.id === DEMO_BOOKING_ID;
          const expanded = expandedId === booking.id;
          const date = new Date(`${booking.date}T12:00:00`);
          const ended =
            new Date(`${booking.date}T${booking.start_time}`).getTime() +
              booking.duration_minutes * 60_000 <=
            now.getTime();
          const open = [
            "PENDING_PAYMENT",
            "PENDING_CONFIRMATION",
            "CONFIRMED",
          ].includes(booking.status);
          return (
            <li
              key={booking.id}
              data-tour={demo ? "demo-booking" : undefined}
              className="rounded-2xl border border-slate-200 bg-surface"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:flex-nowrap sm:p-4">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedId(expanded ? null : booking.id)}
                  className="flex min-w-0 flex-1 basis-full items-center gap-3 text-left sm:basis-auto sm:gap-4"
                >
                  <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <span className="text-[11px] leading-none">
                      {date.toLocaleDateString("en", { month: "short" })}
                    </span>
                    <strong className="mt-1 text-lg leading-none">
                      {date.getDate()}
                    </strong>
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm text-slate-900 sm:text-base">
                      {booking.customer_name ?? `Customer ${booking.customer_id}`}
                    </strong>
                    <span className="block truncate text-xs text-slate-500 sm:text-sm">
                      {clock(booking.start_time)} to{" "}
                      {endTime(booking.start_time, booking.duration_minutes)} ·{" "}
                      {booking.service_name}
                    </span>
                    {booking.pay_in_cash && booking.payment_status === "UNPAID" && (
                      <span className="mt-0.5 block text-xs font-medium text-blue-700">
                        Wants to pay cash
                      </span>
                    )}
                    {bookingExtras(booking) && (
                      <span className="mt-0.5 block text-xs font-medium text-blue-700">
                        {bookingExtras(booking)}
                      </span>
                    )}
                    <span
                      className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium sm:hidden ${bookingStatusClass(booking.status)}`}
                    >
                      {demo ? "Example" : SHORT_STATUS[booking.status]}
                    </span>
                  </span>
                  <span
                    className={`hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-medium sm:inline ${bookingStatusClass(booking.status)}`}
                  >
                    {demo ? "Example" : SHORT_STATUS[booking.status]}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 text-slate-400 transition ${expanded ? "rotate-180" : ""}`}
                  />
                </button>
                {booking.status === "PENDING_CONFIRMATION" &&
                  booking.payment_status === "AWAITING_VERIFICATION" && (
                    <Link
                      href="/dashboard/payments"
                      className={`${PRIMARY_ACTION} w-full sm:w-auto`}
                    >
                      <CreditCard size={16} />
                      Check payment
                    </Link>
                  )}
                {booking.status === "PENDING_CONFIRMATION" &&
                  booking.payment_status !== "AWAITING_VERIFICATION" && (
                  <button
                    type="button"
                    disabled={demo}
                    onClick={() => promptStatusChange(booking, "CONFIRMED")}
                    className={`${PRIMARY_ACTION} w-full sm:w-auto`}
                  >
                    <Check size={16} />
                    Confirm
                  </button>
                )}
                {booking.status === "CONFIRMED" &&
                  ended && (
                    <button
                      type="button"
                      onClick={() => promptStatusChange(booking, "COMPLETED")}
                      className={`${PRIMARY_ACTION} w-full sm:w-auto`}
                    >
                      <Check size={16} />
                      Mark done
                    </button>
                  )}
              </div>

              {expanded && (
                <div className="border-t border-slate-100 p-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-4">
                    <div>
                      <dt className="text-xs text-slate-500">Status</dt>
                      <dd className="font-semibold text-slate-900">
                        {titleCase(booking.status)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Total</dt>
                      <dd className="font-semibold text-slate-900">
                        {booking.series_reference
                          ? `Included in ${booking.series_reference}`
                          : money(booking.total_price, booking.currency)}
                        {booking.discount_name && (
                          <span className="block text-xs font-normal text-emerald-700">
                            {booking.discount_name}, saves{" "}
                            {money(booking.discount_amount ?? 0, booking.currency)}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Payment</dt>
                      <dd>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${paymentStatusClass(booking.payment_status)}`}
                        >
                          {titleCase(booking.payment_status)}
                        </span>
                        {booking.pay_in_cash &&
                          booking.payment_status !== "PAID" && (
                            <span className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                              <Banknote size={14} />
                              Paying cash
                            </span>
                          )}
                        {Number(booking.amount_paid) > 0 && (
                          <span className="mt-1 block text-xs text-slate-600">
                            {money(booking.amount_paid ?? 0, booking.currency)}{" "}
                            received
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Reference</dt>
                      <dd className="flex flex-wrap items-center gap-1.5 break-all font-mono text-xs font-semibold text-slate-900">
                        {booking.reference}
                        {!demo && <CopyButton value={booking.reference} />}
                      </dd>
                    </div>
                    {booking.customer_phone && (
                      <div>
                        <dt className="text-xs text-slate-500">Phone</dt>
                        <dd>
                          <a
                            href={`tel:${booking.customer_phone.replace(/[^+\d]/g, "")}`}
                            className="font-semibold text-blue-600"
                          >
                            {booking.customer_phone}
                          </a>
                        </dd>
                      </div>
                    )}
                    {Number(booking.deposit_required) > 0 && (
                      <div>
                        <dt className="text-xs text-slate-500">Deposit</dt>
                        <dd className="font-semibold text-slate-900">
                          {money(booking.deposit_required, booking.currency)}
                        </dd>
                      </div>
                    )}
                    {booking.expires_at &&
                      booking.status === "PENDING_PAYMENT" && (
                        <div>
                          <dt className="text-xs text-slate-500">Pay by</dt>
                          <dd className="font-semibold text-amber-700">
                            {formatWhen(booking.expires_at)}
                          </dd>
                        </div>
                      )}
                  </dl>
                  {booking.notes && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      {booking.notes}
                    </p>
                  )}
                  {!demo && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {balanceOf(booking) > 0 && (
                        <button
                          type="button"
                          onClick={() => openCashModal(booking)}
                          className={SMALL_ACTION}
                        >
                          <Banknote size={15} />
                          Record cash
                        </button>
                      )}
                      {(booking.status === "PENDING_CONFIRMATION" ||
                        booking.status === "CONFIRMED") && (
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(booking)}
                          className={SMALL_ACTION}
                        >
                          <CalendarClock size={15} />
                          Reschedule
                        </button>
                      )}
                      {booking.status === "CONFIRMED" &&
                        !ended && (
                          <button
                            type="button"
                            onClick={() =>
                              promptStatusChange(booking, "COMPLETED")
                            }
                            className={SMALL_ACTION}
                          >
                            <Check size={15} />
                            Mark done
                          </button>
                        )}
                      <a
                        href={api.bookingCalendarUrl(booking)}
                        download={`${booking.reference}.ics`}
                        className={SMALL_ACTION}
                      >
                        <CalendarPlus size={15} />
                        Add to calendar
                      </a>
                      {(booking.status === "PENDING_PAYMENT" ||
                        booking.status === "PENDING_CONFIRMATION") && (
                        <button
                          type="button"
                          onClick={() => promptStatusChange(booking, "REJECTED")}
                          className={DANGER_ACTION}
                        >
                          <X size={15} />
                          Reject
                        </button>
                      )}
                      {open && (
                        <button
                          type="button"
                          onClick={() => promptCancelBooking(booking)}
                          className={DANGER_ACTION}
                        >
                          <Ban size={15} />
                          Cancel
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="rounded-2xl border border-dashed border-slate-300 bg-surface px-5 py-12 text-center text-sm text-slate-500">
            {search ? "No bookings match your search." : "Nothing here yet."}
          </li>
        )}
      </ul>

      {/* Wide lively Create Booking Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Create booking"
        subtitle={`Books a slot directly on the schedule for @${provider.username}.`}
        icon={CalendarDays}
        size="xl"
      >
        <form onSubmit={handleCreate} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                First name *
              </label>
              <TextInput
                kind="name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Alex"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Last name *
              </label>
              <TextInput
                kind="name"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Smith"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Email
              </label>
              <TextInput
                kind="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className={fieldClass}
              />
              <SpamNote>
                Ask them to check their spam folder for our emails.
              </SpamNote>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Phone
              </label>
              <TextInput
                kind="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+264 ..."
                className={fieldClass}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Service *
              </label>
              <Select
                label="Service"
                value={serviceId}
                onChange={(next) => {
                  setServiceId(next);
                  const service = activeServices.find(
                    (item) => String(item.id) === next,
                  );
                  if (service) setDuration(service.duration_minutes);
                }}
                options={[
                  { value: "", label: "Select a service" },
                  ...activeServices.map((service) => ({
                    value: String(service.id),
                    label: service.name,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Date *
              </label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Start time *
              </label>
              <input
                required
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <DurationInput
                label="Length *"
                value={duration}
                onChange={setDuration}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <TextArea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional session details or customer requests..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
            />
          </div>

          {createError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {createError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPending || !selectedService}
              className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {createPending ? "Creating..." : "Create booking"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Lively Reschedule Modal */}
      <Modal
        open={rescheduleTarget !== null}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.reference ?? ""}`}
        subtitle={
          rescheduleTarget
            ? `${rescheduleTarget.service_name} · Currently ${rescheduleTarget.date} at ${clock(rescheduleTarget.start_time)}`
            : ""
        }
        icon={CalendarClock}
        size="md"
      >
        <form onSubmit={handleReschedule} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                New date *
              </label>
              <input
                type="date"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                New start time *
              </label>
              <input
                type="time"
                required
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
                className={fieldClass}
              />
            </div>
          </div>

          {rescheduleError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {rescheduleError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reschedulePending}
              className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {reschedulePending ? "Saving..." : "Save new time"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={cashTarget !== null}
        onClose={() => setCashTarget(null)}
        title="Record cash"
        subtitle={
          cashTarget
            ? `${cashTarget.customer_name ?? cashTarget.reference}, ${cashTarget.service_name}`
            : ""
        }
        icon={Banknote}
        size="md"
      >
        {cashTarget && (
          <form onSubmit={handleCash} className="space-y-4">
            <div>
              <label
                htmlFor="cash-amount"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Amount received ({cashTarget.currency})
              </label>
              <NumberInput
                id="cash-amount"
                inputMode="decimal"
                required
                min="0.01"
                step="0.01"
                max={balanceOf(cashTarget).toFixed(2)}
                value={cashAmount}
                onChange={(e) => setCashAmount(e.target.value)}
                className={fieldClass}
              />
              <p className="mt-1.5 text-xs text-slate-500">
                {money(balanceOf(cashTarget), cashTarget.currency)} left to pay
                of {money(cashTarget.total_price, cashTarget.currency)}.
              </p>
            </div>
            <div>
              <label
                htmlFor="cash-note"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Note (optional)
              </label>
              <TextInput
                kind="text"
                id="cash-note"
                maxLength={500}
                value={cashNote}
                onChange={(e) => setCashNote(e.target.value)}
                placeholder="e.g. Receipt 104"
                className={fieldClass}
              />
            </div>
            {cashError && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {cashError}
              </p>
            )}
            <button
              type="submit"
              disabled={cashPending}
              className={`${PRIMARY_ACTION} w-full py-3`}
            >
              {cashPending ? "Saving..." : "Record cash"}
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        inputLabel={confirmState?.inputLabel}
        inputPlaceholder={confirmState?.inputPlaceholder}
        pending={confirmPending}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
