import Link from "next/link";
import type { Booking } from "@/types";

interface RecentBookingsProps {
  bookings: Booking[];
}

function getStatusStyle(status: Booking["bookingStatus"]) {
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
  }
}

export default function RecentBookings({ bookings }: RecentBookingsProps) {
  const recent = [...bookings]
    .sort((a, b) =>
      `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`),
    )
    .slice(0, 5);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Recent bookings</h2>
          <p className="mt-1 text-sm text-slate-500">
            Your latest customer appointments
          </p>
        </div>

        <Link
          href="/dashboard/bookings"
          className="text-sm font-medium text-blue-600 hover:text-blue-700"
        >
          View all
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-150 text-left">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
              <th className="pb-3 font-medium">Customer</th>
              <th className="pb-3 font-medium">Service</th>
              <th className="pb-3 font-medium">Date</th>
              <th className="pb-3 font-medium">Status</th>
              <th className="pb-3 text-right font-medium">Price</th>
            </tr>
          </thead>

          <tbody>
            {recent.map((booking) => (
              <tr
                key={booking.id}
                className="border-b border-slate-50 last:border-0"
              >
                <td className="py-4 pr-4">
                  <p className="text-sm font-medium text-slate-800">
                    {booking.customerName}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{booking.id}</p>
                </td>

                <td className="py-4 pr-4 text-sm text-slate-600">
                  {booking.serviceName}
                </td>

                <td className="py-4 pr-4">
                  <p className="text-sm text-slate-700">{booking.date}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {booking.startTime}
                  </p>
                </td>

                <td className="py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                      booking.bookingStatus,
                    )}`}
                  >
                    {booking.bookingStatus}
                  </span>
                </td>

                <td className="py-4 text-right text-sm font-semibold text-slate-800">
                  N$ {booking.price.toFixed(2)}
                </td>
              </tr>
            ))}

            {recent.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  No bookings for this provider yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
