"use client";

import { useSyncExternalStore } from "react";
import { CalendarDays, CalendarClock, Wallet, CalendarX } from "lucide-react";

import type { Booking, DashboardStat } from "@/types";
import { initialBookings } from "@/lib/mock-data";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { useCurrentProvider } from "@/hooks/use-current-provider";

import StatCard from "@/components/dashboard/stat-card";
import ActivityChart from "@/components/dashboard/activity-chart";
import RecentBookings from "@/components/dashboard/recent-bookings";

const statIcons = [CalendarDays, CalendarClock, Wallet, CalendarX];

function getTodayString() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

const subscribe = () => () => {};

function useTodayString(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => getTodayString(),
    () => null,
  );
}

export default function DashboardPage() {
  const { currentProvider, isLoaded: providerLoaded } = useCurrentProvider();

  const [bookings, , bookingsLoaded] = useLocalStorage<Booking[]>(
    "bookit_bookings",
    initialBookings,
  );

  const todayString = useTodayString();

  if (!providerLoaded || !bookingsLoaded || todayString === null) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  const providerBookings = bookings.filter(
    (booking) => booking.providerId === currentProvider.id,
  );

  const totalBookings = providerBookings.length;

  const upcomingBookings = providerBookings.filter(
    (booking) =>
      booking.date >= todayString &&
      (booking.bookingStatus === "PENDING" ||
        booking.bookingStatus === "CONFIRMED"),
  ).length;

  const bookingValue = providerBookings
    .filter(
      (booking) =>
        booking.bookingStatus !== "CANCELLED" &&
        booking.bookingStatus !== "REJECTED",
    )
    .reduce((total, booking) => total + booking.price, 0);

  const cancelledBookings = providerBookings.filter(
    (booking) =>
      booking.bookingStatus === "CANCELLED" ||
      booking.bookingStatus === "REJECTED",
  ).length;

  const dashboardStats: DashboardStat[] = [
    {
      title: "Total Bookings",
      value: totalBookings.toString(),
      change: "All time",
      description: "All recorded appointments",
      trend: "neutral",
    },
    {
      title: "Upcoming Appointments",
      value: upcomingBookings.toString(),
      change: "Scheduled",
      description: "Pending and confirmed appointments",
      trend: "neutral",
    },
    {
      title: "Booking Value",
      value: `N$ ${bookingValue.toFixed(2)}`,
      change: "Total",
      description: "Excluding cancelled and rejected bookings",
      trend: "neutral",
    },
    {
      title: "Cancelled Bookings",
      value: cancelledBookings.toString(),
      change: "All time",
      description: "Cancelled and rejected appointments",
      trend: "neutral",
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-blue-600">
          Your business at a glance
        </p>

        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Dashboard overview
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Here&apos;s what&apos;s happening with {currentProvider.name}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardStats.map((stat, index) => {
          const Icon = statIcons[index];

          return <StatCard key={stat.title} stat={stat} icon={Icon} />;
        })}
      </div>

      <div className="grid grid-cols-1 gap-6">
        <ActivityChart bookings={providerBookings} />
      </div>

      <RecentBookings bookings={providerBookings} />
    </div>
  );
}
