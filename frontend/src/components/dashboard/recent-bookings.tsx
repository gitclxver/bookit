import { recentBookings } from "@/lib/mock-data";
import type { BookingStatus } from "@/types";
import Link from "next/link";

const statusStyles: Record<BookingStatus, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700",
  PENDING: "bg-amber-50 text-amber-700",
  CANCELLED: "bg-red-50 text-red-700",
  COMPLETED: "bg-blue-50 text-blue-700",
};

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export default function RecentBookings() {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 p-6">
        <div>
          <h2 className="font-semibold text-slate-900">Recent bookings</h2>
          <p className="mt-1 text-sm text-slate-500">
            Your latest customer appointments
          </p>
        </div>

        <Link
          href="/dashboard/bookings"
          className="text-sm font-semibold text-blue-600 hover:text-blue-700"
        >
          View all
        </Link>
      </div>

      <div className="overflow-x-auto">
        {/* <table className="w-full min-w-[750px] text-left"> */}
        <table className="w-full min-w-187.5 text-left">
          <thead className="bg-slate-50">
            <tr className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-6 py-4">Customer</th>
              <th className="px-6 py-4">Service</th>
              <th className="px-6 py-4">Date & time</th>
              <th className="px-6 py-4">Price</th>
              <th className="px-6 py-4">Status</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {recentBookings.map((booking) => (
              <tr
                key={booking.id}
                className="transition-colors hover:bg-slate-50"
              >
                <td className="px-6 py-4">
                  <p className="text-sm font-medium text-slate-800">
                    {booking.customerName}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{booking.id}</p>
                </td>

                <td className="px-6 py-4 text-sm text-slate-600">
                  {booking.serviceName}
                </td>

                <td className="px-6 py-4">
                  <p className="text-sm text-slate-700">
                    {formatDate(booking.date)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{booking.time}</p>
                </td>

                <td className="px-6 py-4 text-sm font-medium text-slate-800">
                  E {booking.price.toFixed(2)}
                </td>

                <td className="px-6 py-4">
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                      statusStyles[booking.status]
                    }`}
                  >
                    {booking.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
