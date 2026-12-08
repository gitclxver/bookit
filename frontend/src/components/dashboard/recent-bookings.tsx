import Link from "next/link";
import type { Booking } from "@/types/api";
import { bookingStatusClass, clock, money, titleCase } from "@/lib/format";

interface RecentBookingsProps {
  bookings: Booking[];
}

export default function RecentBookings({ bookings }: RecentBookingsProps) {
  const recent = [...bookings]
    .sort((a, b) =>
      `${b.date} ${b.start_time}`.localeCompare(`${a.date} ${a.start_time}`),
    )
    .slice(0, 5);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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

      {/* Mobile card list */}
      <div className="mt-4 divide-y divide-slate-100 sm:hidden">
        {recent.map((booking) => (
          <div key={booking.id} className="space-y-2 py-3.5 first:pt-1 last:pb-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-slate-800">
                  {booking.reference}
                </p>
                <p className="truncate text-sm font-medium text-slate-900">
                  {booking.service_name}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold text-slate-900">
                {money(booking.total_price, booking.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {booking.date} · {clock(booking.start_time)}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${bookingStatusClass(booking.status)}`}
              >
                {titleCase(booking.status)}
              </span>
            </div>
          </div>
        ))}
        {recent.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-500">
            No bookings yet.
          </p>
        )}
      </div>

      {/* Desktop table */}
      <div className="mt-6 hidden overflow-x-auto sm:block">
        <table className="w-full min-w-150 text-left">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
              <th className="pb-3 font-medium">Booking</th>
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
                    {booking.reference}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Customer #{booking.customer_id}
                  </p>
                </td>
                <td className="py-4 pr-4 text-sm text-slate-600">
                  {booking.service_name}
                </td>
                <td className="py-4 pr-4">
                  <p className="text-sm text-slate-700">{booking.date}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {clock(booking.start_time)}
                  </p>
                </td>
                <td className="py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${bookingStatusClass(booking.status)}`}
                  >
                    {titleCase(booking.status)}
                  </span>
                </td>
                <td className="py-4 text-right text-sm font-semibold text-slate-800">
                  {money(booking.total_price, booking.currency)}
                </td>
              </tr>
            ))}

            {recent.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="py-10 text-center text-sm text-slate-500"
                >
                  No bookings yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
