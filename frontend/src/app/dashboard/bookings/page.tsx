"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Plus, Search, X, Check, Ban, CalendarDays, Clock } from "lucide-react";

import type {
  Booking,
  BookingStatus,
  Customer,
  PaymentStatus,
  Service,
} from "@/types";

import {
  initialBookings,
  initialCustomers,
  initialServices,
} from "@/lib/mock-data";

import { useLocalStorage } from "@/hooks/use-local-storage";
import { useCurrentProvider } from "@/hooks/use-current-provider";

function getTodayDate(): string {
  const today = new Date();

  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

// Keeps the server and initial hydration snapshots consistent.
function subscribeToDate() {
  return () => {};
}

function useTodayDate(): string | null {
  return useSyncExternalStore(subscribeToDate, getTodayDate, () => null);
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function getEndTime(startTime: string, duration: number): string {
  const totalMinutes = toMinutes(startTime) + duration;

  const endHours = Math.floor(totalMinutes / 60);
  const endMinutes = totalMinutes % 60;

  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(
    2,
    "0",
  )}`;
}

function getStatusStyle(status: BookingStatus): string {
  switch (status) {
    case "CONFIRMED":
      return "bg-green-50 text-green-700";

    case "PENDING":
      return "bg-amber-50 text-amber-700";

    case "COMPLETED":
      return "bg-blue-50 text-blue-700";

    case "CANCELLED":
    case "REJECTED":
      return "bg-red-50 text-red-700";

    default:
      return "bg-slate-50 text-slate-700";
  }
}

export default function BookingsPage() {
  const { currentProvider, isLoaded: providerLoaded } = useCurrentProvider();

  // Bookings
  const [bookings, setBookings, bookingsLoaded] = useLocalStorage<Booking[]>(
    "bookit_bookings",
    initialBookings,
  );

  // Services
  const [services, , servicesLoaded] = useLocalStorage<Service[]>(
    "bookit_services",
    initialServices,
  );

  // Customers
  const [customers, setCustomers, customersLoaded] = useLocalStorage<
    Customer[]
  >("bookit_customers", initialCustomers);

  const [showModal, setShowModal] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Form fields
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [duration, setDuration] = useState(60);

  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("UNPAID");

  const todayDate = useTodayDate();
  const resolvedDate = date || todayDate || "";

  // Only show active services belonging to the selected provider.
  const providerServices = useMemo(
    () =>
      services.filter(
        (service) =>
          service.providerId === currentProvider.id && service.isActive,
      ),
    [services, currentProvider.id],
  );

  // If the provider changes, clear the previously selected service.
  // This prevents a service belonging to another provider being used.
  useEffect(() => {
    setServiceId("");
    setDuration(60);
  }, [currentProvider.id]);

  const selectedService = providerServices.find(
    (service) => service.id === serviceId,
  );

  // Calculate the booking price based on the service's pricing model.
  const appointmentPrice = selectedService
    ? selectedService.pricingType === "HOURLY"
      ? selectedService.price * (duration / 60)
      : selectedService.price
    : 0;

  // Only bookings belonging to the selected provider.
  const providerBookings = useMemo(
    () =>
      bookings.filter((booking) => booking.providerId === currentProvider.id),
    [bookings, currentProvider.id],
  );

  // Search and filter the selected provider's bookings.
  const filteredBookings = useMemo(
    () =>
      providerBookings
        .filter((booking) => {
          const searchTerm = search.toLowerCase();

          const matchesSearch =
            booking.customerName.toLowerCase().includes(searchTerm) ||
            booking.serviceName.toLowerCase().includes(searchTerm) ||
            booking.id.toLowerCase().includes(searchTerm);

          const matchesStatus =
            statusFilter === "ALL" || booking.bookingStatus === statusFilter;

          return matchesSearch && matchesStatus;
        })
        .sort((a, b) =>
          `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
        ),
    [providerBookings, search, statusFilter],
  );

  function resetForm() {
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setServiceId("");
    setDate("");
    setStartTime("09:00");
    setDuration(60);
    setPaymentStatus("UNPAID");
  }

  function handleServiceChange(id: string) {
    setServiceId(id);

    const service = providerServices.find((item) => item.id === id);

    if (service) {
      setDuration(service.duration);
    }
  }

  function handleCreateBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Recheck that the selected service still belongs to this provider.
    const service = providerServices.find((item) => item.id === serviceId);

    if (!service) {
      alert("Please select an active service for this provider.");
      return;
    }

    if (!customerName.trim()) {
      alert("Please enter the customer's name.");
      return;
    }

    if (!resolvedDate) {
      alert("Please select an appointment date.");
      return;
    }

    if (todayDate && resolvedDate < todayDate) {
      alert("The appointment date cannot be in the past.");
      return;
    }

    if (!startTime) {
      alert("Please select an appointment start time.");
      return;
    }

    if (!Number.isInteger(duration) || duration < 5 || duration % 5 !== 0) {
      alert("Duration must be in 5-minute increments.");
      return;
    }

    const startMinutes = toMinutes(startTime);
    const endMinutes = startMinutes + duration;

    // There are 1,440 minutes in a day.
    if (startMinutes < 0 || startMinutes >= 1440 || endMinutes > 1440) {
      alert("The appointment must finish on the same day.");
      return;
    }

    const endTime = getEndTime(startTime, duration);

    // Check for overlapping bookings belonging to this provider.
    const hasConflict = providerBookings.some((booking) => {
      if (
        booking.date !== resolvedDate ||
        booking.bookingStatus === "CANCELLED" ||
        booking.bookingStatus === "REJECTED"
      ) {
        return false;
      }

      const existingStart = toMinutes(booking.startTime);
      const existingEnd = toMinutes(booking.endTime);

      return startMinutes < existingEnd && endMinutes > existingStart;
    });

    if (hasConflict) {
      alert("This provider already has a booking during that time.");
      return;
    }

    // Find an existing customer by email, if an email was provided.
    const normalizedEmail = customerEmail.trim().toLowerCase();

    let customer = customers.find(
      (item) =>
        normalizedEmail &&
        item.email &&
        item.email.trim().toLowerCase() === normalizedEmail,
    );

    // Create a new customer if no matching customer exists.
    if (!customer) {
      customer = {
        id: createId("CUS"),
        name: customerName.trim(),
        email: customerEmail.trim(),
        phone: customerPhone.trim(),
      };

      setCustomers((previous) => [...previous, customer!]);
    }

    // Create the booking.
    const newBooking: Booking = {
      id: createId("BK"),
      providerId: currentProvider.id,
      customerId: customer.id,
      serviceId: service.id,

      // Store snapshots so later service edits do not change old bookings.
      customerName: customerName.trim(),
      serviceName: service.name,

      date: resolvedDate,
      startTime,
      endTime,
      duration,

      price: appointmentPrice,

      bookingStatus: "PENDING",
      paymentStatus,
    };

    setBookings((previous) => [...previous, newBooking]);

    resetForm();
    setShowModal(false);
  }

  function updateBookingStatus(bookingId: string, status: BookingStatus) {
    setBookings((previous) =>
      previous.map((booking) =>
        booking.id === bookingId && booking.providerId === currentProvider.id
          ? {
              ...booking,
              bookingStatus: status,
            }
          : booking,
      ),
    );
  }

  function updatePaymentStatus(bookingId: string, status: PaymentStatus) {
    setBookings((previous) =>
      previous.map((booking) =>
        booking.id === bookingId && booking.providerId === currentProvider.id
          ? {
              ...booking,
              paymentStatus: status,
            }
          : booking,
      ),
    );
  }

  // Do not render the page until all required local data has loaded.
  if (
    !providerLoaded ||
    !bookingsLoaded ||
    !servicesLoaded ||
    !customersLoaded
  ) {
    return <p className="text-sm text-slate-500">Loading bookings...</p>;
  }

  return (
    <div className="space-y-7">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-blue-600">
            Manage appointments
          </p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Bookings
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage bookings for {currentProvider.name}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} />
          Create booking
        </button>
      </div>

      {/* Search and filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers, services or booking IDs..."
            className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
        >
          <option value="ALL">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* Bookings table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-4 font-medium">Customer</th>

                <th className="px-5 py-4 font-medium">Service</th>

                <th className="px-5 py-4 font-medium">Appointment</th>

                <th className="px-5 py-4 font-medium">Price</th>

                <th className="px-5 py-4 font-medium">Booking status</th>

                <th className="px-5 py-4 font-medium">Payment</th>

                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredBookings.map((booking) => (
                <tr
                  key={booking.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="px-5 py-4">
                    <p className="text-sm font-semibold text-slate-800">
                      {booking.customerName}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">{booking.id}</p>
                  </td>

                  <td className="px-5 py-4">
                    <p className="text-sm text-slate-700">
                      {booking.serviceName}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {booking.duration} minutes
                    </p>
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2 text-sm text-slate-700">
                      <CalendarDays size={15} className="text-slate-400" />
                      {booking.date}
                    </div>

                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <Clock size={14} />
                      {booking.startTime} – {booking.endTime}
                    </div>
                  </td>

                  <td className="px-5 py-4 text-sm font-semibold text-slate-800">
                    N$ {booking.price.toFixed(2)}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                        booking.bookingStatus,
                      )}`}
                    >
                      {booking.bookingStatus}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <select
                      value={booking.paymentStatus}
                      onChange={(event) =>
                        updatePaymentStatus(
                          booking.id,
                          event.target.value as PaymentStatus,
                        )
                      }
                      className="max-w-36 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-700"
                    >
                      <option value="UNPAID">Unpaid</option>
                      <option value="DEPOSIT_PAID">Deposit paid</option>
                      <option value="PARTIALLY_PAID">Partially paid</option>
                      <option value="PAID">Paid</option>
                      <option value="REFUNDED">Refunded</option>
                    </select>
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      {booking.bookingStatus === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateBookingStatus(booking.id, "CONFIRMED")
                            }
                            title="Confirm booking"
                            className="rounded-lg bg-green-50 p-2 text-green-700 hover:bg-green-100"
                          >
                            <Check size={16} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateBookingStatus(booking.id, "REJECTED")
                            }
                            title="Reject booking"
                            className="rounded-lg bg-red-50 p-2 text-red-700 hover:bg-red-100"
                          >
                            <X size={16} />
                          </button>
                        </>
                      )}

                      {booking.bookingStatus === "CONFIRMED" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              updateBookingStatus(booking.id, "COMPLETED")
                            }
                            title="Mark as completed"
                            className="rounded-lg bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
                          >
                            <Check size={16} />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateBookingStatus(booking.id, "CANCELLED")
                            }
                            title="Cancel booking"
                            className="rounded-lg bg-red-50 p-2 text-red-700 hover:bg-red-100"
                          >
                            <Ban size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {filteredBookings.length === 0 && (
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

      {/* Create booking modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Create booking
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Create an appointment for {currentProvider.name}.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowModal(false);
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                aria-label="Close booking form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="mt-6 space-y-5">
              {/* Customer name */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Customer name
                </label>

                <input
                  required
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Enter customer name"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {/* Customer contact details */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Customer email
                  </label>

                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(event) => setCustomerEmail(event.target.value)}
                    placeholder="customer@example.com"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Customer phone
                  </label>

                  <input
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Phone number"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Service selection */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Service
                </label>

                <select
                  required
                  value={serviceId}
                  onChange={(event) => handleServiceChange(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Select a service</option>

                  {providerServices.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>

                {providerServices.length === 0 && (
                  <p className="mt-2 text-xs text-amber-600">
                    This provider has no active services. Add a service first.
                  </p>
                )}
              </div>

              {/* Appointment details */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Date
                  </label>

                  <input
                    required
                    type="date"
                    min={todayDate ?? undefined}
                    value={resolvedDate}
                    onChange={(event) => setDate(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Start time
                  </label>

                  <input
                    required
                    type="time"
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Duration (minutes)
                  </label>

                  <input
                    required
                    type="number"
                    min={5}
                    step={5}
                    value={duration}
                    onChange={(event) =>
                      setDuration(Number(event.target.value))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Payment status */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Payment status
                </label>

                <select
                  value={paymentStatus}
                  onChange={(event) =>
                    setPaymentStatus(event.target.value as PaymentStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  <option value="UNPAID">Unpaid</option>
                  <option value="DEPOSIT_PAID">Deposit paid</option>
                  <option value="PARTIALLY_PAID">Partially paid</option>
                  <option value="PAID">Paid</option>
                </select>
              </div>

              {/* Price calculation */}
              {selectedService && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">
                      Calculated booking price
                    </span>

                    <span className="text-lg font-bold text-slate-900">
                      N$ {appointmentPrice.toFixed(2)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-400">
                    {selectedService.pricingType === "HOURLY"
                      ? `N$ ${selectedService.price.toFixed(
                          2,
                        )} per hour × ${duration} minutes`
                      : "Fixed service price; duration does not change the price."}
                  </p>
                </div>
              )}

              {/* Form actions */}
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowModal(false);
                  }}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={!selectedService}
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Create booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
