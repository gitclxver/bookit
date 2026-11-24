import { CalendarDays, CalendarClock, Wallet, CalendarX } from "lucide-react";

import { dashboardStats } from "@/lib/mock-data";
import StatCard from "@/components/dashboard/stat-card";
import ActivityChart from "@/components/dashboard/activity-chart";
import RecentBookings from "@/components/dashboard/recent-bookings";

const statIcons = [CalendarDays, CalendarClock, Wallet, CalendarX];

export default function DashboardPage() {
  return (
    <div className="space-y-8">
      {/* Page heading */}
      <div>
        <p className="text-sm font-medium text-blue-600">
          Your business at a glance
        </p>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Dashboard overview
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Here&apos;s what&apos;s happening with your business.
        </p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardStats.map((stat, index) => {
          const Icon = statIcons[index];

          return <StatCard key={stat.title} stat={stat} icon={Icon} />;
        })}
      </div>

      {/* Activity chart */}
      <div className="grid grid-cols-1 gap-6">
        <ActivityChart />
      </div>

      {/* Recent bookings */}
      <RecentBookings />
    </div>
  );
}
