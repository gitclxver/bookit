"use client";

import type { Booking } from "@/types/api";

interface ActivityChartProps {
  bookings: Booking[];
}

export default function ActivityChart({ bookings }: ActivityChartProps) {
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - 6 + index);

    const dateString = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");

    return {
      date: dateString,
      day: date.toLocaleDateString("en", { weekday: "short" }),
    };
  });

  const activity = days.map((day) => ({
    ...day,
    bookings: bookings.filter(
      (booking) =>
        booking.date === day.date &&
        booking.status !== "CANCELLED" &&
        booking.status !== "REJECTED",
    ).length,
  }));

  const maxBookings = Math.max(...activity.map((item) => item.bookings), 1);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h2 className="font-semibold text-slate-900">Booking activity</h2>
        <p className="mt-1 text-sm text-slate-500">
          Bookings over the last seven days
        </p>
      </div>

      <div className="mt-6 flex h-44 items-end justify-between gap-1.5 sm:mt-8 sm:h-52 sm:gap-3">
        {activity.map((item) => {
          const height =
            item.bookings === 0 ? 4 : (item.bookings / maxBookings) * 100;

          return (
            <div
              key={item.date}
              className="flex h-full flex-1 flex-col items-center justify-end gap-2"
            >
              <span className="text-xs font-medium text-slate-500">
                {item.bookings}
              </span>
              <div className="flex h-full w-full items-end justify-center">
                <div
                  className="w-full max-w-12 rounded-t-lg bg-blue-500 transition-all"
                  style={{ height: `${height}%` }}
                />
              </div>
              <span className="text-xs text-slate-400">{item.day}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
