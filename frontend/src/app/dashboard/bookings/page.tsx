"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  CreditCard,
  Plus,
  Search,
  X,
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
  todayInputValue,
} from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import ConfirmDialog, { type ConfirmTone } from "@/components/ui/confirm-dialog";
import CopyButton from "@/components/ui/copy-button";
import Modal from "@/components/ui/modal";
import type { Booking, Service } from "@/types/api";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

const STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
];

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
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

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
    const term = search.toLowerCase();
    return (bookings ?? [])
      .filter((booking) => {
        const matchesSearch =
          booking.reference.toLowerCase().includes(term) ||
          booking.service_name.toLowerCase().includes(term) ||
          String(booking.customer_id).includes(term) ||
          (booking.notes ?? "").toLowerCase().includes(term);
        const matchesStatus =
          statusFilter === "ALL" || booking.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) =>
        `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`),
      );
  }, [bookings, search, statusFilter]);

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
      !["DEPOSIT_PAID", "PARTIALLY_PAID", "PAID"].includes(
        booking.payment_status,
      )
    ) {
      setConfirmState({
        title: `Verify deposit before confirming ${booking.reference}`,
        description: `This booking requires a ${money(booking.deposit_required, booking.currency)} deposit (payment status: ${titleCase(booking.payment_status)}). Verify the customer's deposit in Payments once received, or share the checkout link so they can submit their payment reference.`,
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
        description: `Confirm ${booking.service_name} on ${booking.date} at ${clock(booking.start_time)}. This updates the booking status and notifies the customer.`,
        confirmLabel: "Confirm booking",
        tone: "success" as ConfirmTone,
      },
      REJECTED: {
        title: `Reject booking ${booking.reference}?`,
        description: `Rejecting frees the slot for ${booking.service_name} on ${booking.date} and notifies the customer.`,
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
      description: `Cancelling frees the ${booking.date} ${clock(booking.start_time)} slot and notifies the customer.`,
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
    return <p className="text-sm text-slate-500">Loading bookings...</p>;
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-blue-600">
            Manage appointments
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Bookings
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage bookings for {provider.business_name}.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"
        >
          <Plus size={18} />
          Create booking
        </button>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search reference, service, customer id, or notes..."
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
        >
          <option value="ALL">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {titleCase(status)}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile card list */}
      <div className="space-y-4 md:hidden">
        {filtered.map((booking) => (
          <div
            key={booking.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {booking.reference}
                  </span>
                  <CopyButton value={booking.reference} />
                </div>
                <p className="mt-1.5 text-base font-bold text-slate-900">
                  {booking.service_name}
                </p>
                <p className="text-xs text-slate-400">
                  Customer #{booking.customer_id} · {booking.duration_minutes}{" "}
                  min
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-slate-900">
                  {money(booking.total_price, booking.currency)}
                </p>
                {Number(booking.deposit_required) > 0 && (
                  <p className="text-[11px] text-slate-400">
                    Dep {money(booking.deposit_required, booking.currency)}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={13} className="text-slate-400" />
                {booking.date}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock size={13} className="text-slate-400" />
                {clock(booking.start_time)} –{" "}
                {endTime(booking.start_time, booking.duration_minutes)}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${bookingStatusClass(booking.status)}`}
              >
                {titleCase(booking.status)}
              </span>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentStatusClass(booking.payment_status)}`}
              >
                {titleCase(booking.payment_status)}
              </span>
            </div>

            {booking.expires_at && booking.status === "PENDING_PAYMENT" && (
              <p className="mt-2 text-xs font-medium text-amber-700">
                Deposit deadline: {formatWhen(booking.expires_at)}
              </p>
            )}

            {booking.notes && (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {booking.notes}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              {(booking.status === "PENDING_PAYMENT" ||
                booking.status === "PENDING_CONFIRMATION") && (
                <Link
                  href={`/book/checkout/${encodeURIComponent(booking.reference)}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
                >
                  <CreditCard size={14} />
                  Checkout
                </Link>
              )}
              {booking.status === "PENDING_CONFIRMATION" && (
                <button
                  type="button"
                  onClick={() => promptStatusChange(booking, "CONFIRMED")}
                  className="inline-flex items-center gap-1 rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-700"
                >
                  <Check size={14} />
                  Confirm
                </button>
              )}
              {(booking.status === "PENDING_PAYMENT" ||
                booking.status === "PENDING_CONFIRMATION") && (
                <button
                  type="button"
                  onClick={() => promptStatusChange(booking, "REJECTED")}
                  className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  <X size={14} />
                  Reject
                </button>
              )}
              {booking.status === "CONFIRMED" && (
                <button
                  type="button"
                  onClick={() => promptStatusChange(booking, "COMPLETED")}
                  className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
                >
                  Complete
                </button>
              )}
              {(booking.status === "PENDING_CONFIRMATION" ||
                booking.status === "CONFIRMED") && (
                <button
                  type="button"
                  onClick={() => openRescheduleModal(booking)}
                  className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Reschedule
                </button>
              )}
              {booking.status !== "CANCELLED" &&
                booking.status !== "REJECTED" &&
                booking.status !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() => promptCancelBooking(booking)}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                  >
                    <Ban size={14} />
                    Cancel
                  </button>
                )}
              <a
                href={api.bookingCalendarUrl(booking.reference)}
                download={`${booking.reference}.ics`}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <CalendarPlus size={14} />
                .ics
              </a>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500">
            No bookings match your search.
          </div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-4 font-medium">Booking</th>
                <th className="px-5 py-4 font-medium">Service</th>
                <th className="px-5 py-4 font-medium">Appointment</th>
                <th className="px-5 py-4 font-medium">Price</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Payment</th>
                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((booking) => (
                <tr
                  key={booking.id}
                  className="border-b border-slate-100 align-top last:border-0"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <p className="font-mono text-sm font-semibold text-slate-800">
                        {booking.reference}
                      </p>
                      <CopyButton value={booking.reference} />
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Customer #{booking.customer_id}
                    </p>
                    {booking.notes && (
                      <p className="mt-2 max-w-48 text-xs text-slate-500">
                        {booking.notes}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm text-slate-700">
                      {booking.service_name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {booking.duration_minutes} minutes
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2 text-sm text-slate-700">
                      <CalendarDays size={15} className="text-slate-400" />
                      {booking.date}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <Clock size={14} />
                      {clock(booking.start_time)} –{" "}
                      {endTime(booking.start_time, booking.duration_minutes)}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-slate-800">
                    {money(booking.total_price, booking.currency)}
                    {Number(booking.deposit_required) > 0 && (
                      <p className="mt-1 text-xs font-medium text-slate-400">
                        Deposit{" "}
                        {money(booking.deposit_required, booking.currency)}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${bookingStatusClass(booking.status)}`}
                    >
                      {titleCase(booking.status)}
                    </span>
                    {booking.expires_at &&
                      booking.status === "PENDING_PAYMENT" && (
                        <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                          Due {formatWhen(booking.expires_at)}
                        </p>
                      )}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentStatusClass(booking.payment_status)}`}
                    >
                      {titleCase(booking.payment_status)}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      {(booking.status === "PENDING_PAYMENT" ||
                        booking.status === "PENDING_CONFIRMATION") && (
                        <Link
                          href={`/book/checkout/${encodeURIComponent(booking.reference)}`}
                          title="Open customer checkout page"
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                        >
                          <CreditCard size={14} />
                          Checkout
                        </Link>
                      )}
                      {booking.status === "PENDING_CONFIRMATION" && (
                        <button
                          type="button"
                          title="Confirm booking"
                          onClick={() =>
                            promptStatusChange(booking, "CONFIRMED")
                          }
                          className="rounded-lg bg-green-50 p-2 text-green-700 transition hover:bg-green-100"
                        >
                          <Check size={16} />
                        </button>
                      )}
                      {(booking.status === "PENDING_PAYMENT" ||
                        booking.status === "PENDING_CONFIRMATION") && (
                        <button
                          type="button"
                          title="Reject booking"
                          onClick={() =>
                            promptStatusChange(booking, "REJECTED")
                          }
                          className="rounded-lg bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
                        >
                          <X size={16} />
                        </button>
                      )}
                      {booking.status === "CONFIRMED" && (
                        <button
                          type="button"
                          title="Mark completed"
                          onClick={() =>
                            promptStatusChange(booking, "COMPLETED")
                          }
                          className="rounded-lg bg-blue-50 px-2.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                        >
                          Complete
                        </button>
                      )}
                      {booking.status !== "CANCELLED" &&
                        booking.status !== "REJECTED" &&
                        booking.status !== "COMPLETED" && (
                          <button
                            type="button"
                            title="Cancel booking"
                            onClick={() => promptCancelBooking(booking)}
                            className="rounded-lg bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
                          >
                            <Ban size={16} />
                          </button>
                        )}
                      {(booking.status === "PENDING_CONFIRMATION" ||
                        booking.status === "CONFIRMED") && (
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(booking)}
                          className="rounded-lg bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
                        >
                          Reschedule
                        </button>
                      )}
                      <a
                        href={api.bookingCalendarUrl(booking.reference)}
                        download={`${booking.reference}.ics`}
                        title="Download calendar invite (.ics)"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
                      >
                        <CalendarPlus size={14} />
                        .ics
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-14 text-center text-sm text-slate-500"
                  >
                    No bookings match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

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
              <input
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
              <input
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
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Phone
              </label>
              <input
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
              <select
                required
                value={serviceId}
                onChange={(event) => {
                  setServiceId(event.target.value);
                  const service = activeServices.find(
                    (item) => String(item.id) === event.target.value,
                  );
                  if (service) setDuration(service.duration_minutes);
                }}
                className={fieldClass}
              >
                <option value="">Select a service</option>
                {activeServices.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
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
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Duration (min) *
              </label>
              <input
                required
                type="number"
                min={5}
                max={1440}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className={fieldClass}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional session details or customer requests..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
            />
          </div>

          {createError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {createError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPending || !selectedService}
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reschedulePending}
              className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {reschedulePending ? "Saving..." : "Save new time"}
            </button>
          </div>
        </form>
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
