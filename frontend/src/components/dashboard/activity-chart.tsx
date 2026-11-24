import { weeklyActivity } from "@/lib/mock-data";

export default function ActivityChart() {
  const maxBookings = Math.max(...weeklyActivity.map((item) => item.bookings));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">Booking activity</h2>
          <p className="mt-1 text-sm text-slate-500">
            Appointments throughout the week
          </p>
        </div>

        <span className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
          This week
        </span>
      </div>

      <div className="mt-8 flex h-48 items-end justify-between gap-3">
        {weeklyActivity.map((item) => {
          const height = Math.max((item.bookings / maxBookings) * 100, 5);

          return (
            <div
              key={item.day}
              className="flex h-full flex-1 flex-col items-center justify-end gap-3"
            >
              <span className="text-xs font-medium text-slate-500">
                {item.bookings}
              </span>

              <div className="flex h-full w-full items-end justify-center">
                <div
                  className="w-full max-w-9 rounded-t-lg bg-blue-500 transition-all hover:bg-blue-600"
                  style={{ height: `${height}%` }}
                  title={`${item.bookings} bookings`}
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
