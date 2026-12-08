"use client";

import { useEffect, useState } from "react";
import { CalendarDays, CalendarClock, Wallet, CalendarX } from "lucide-react";
import type { DashboardStat } from "@/types";
import type { Booking } from "@/types/api";
import { api, ApiError } from "@/lib/api";
import { money } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import StatCard from "@/components/dashboard/stat-card";
import ActivityChart from "@/components/dashboard/activity-chart";
import RecentBookings from "@/components/dashboard/recent-bookings";

const statIcons = [CalendarDays, CalendarClock, Wallet, CalendarX];

function todayString() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function DashboardPage() {
  const { token, provider } = useAuth();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .bookings(token)
      .then((items) => {
        if (active) setBookings(items);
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

  if (!provider || bookings === null) {
    return <p className="text-sm text-slate-500">Loading dashboard...</p>;
  }

  const today = todayString();
  const upcoming = bookings.filter(
    (booking) =>
      booking.date >= today &&
      (booking.status === "PENDING_PAYMENT" ||
        booking.status === "PENDING_CONFIRMATION" ||
        booking.status === "CONFIRMED"),
  ).length;

  const bookingValue = bookings
    .filter(
      (booking) =>
        booking.status !== "CANCELLED" && booking.status !== "REJECTED",
    )
    .reduce((total, booking) => total + Number(booking.total_price), 0);

  const cancelled = bookings.filter(
    (booking) =>
      booking.status === "CANCELLED" || booking.status === "REJECTED",
  ).length;

  const dashboardStats: DashboardStat[] = [
    {
      title: "Total Bookings",
      value: bookings.length.toString(),
      change: "All time",
      description: "All recorded appointments",
      trend: "neutral",
    },
    {
      title: "Upcoming Appointments",
      value: upcoming.toString(),
      change: "Scheduled",
      description: "Pending and confirmed appointments",
      trend: "neutral",
    },
    {
      title: "Booking Value",
      value: money(bookingValue, provider.currency),
      change: "Total",
      description: "Excluding cancelled and rejected bookings",
      trend: "neutral",
    },
    {
      title: "Cancelled Bookings",
      value: cancelled.toString(),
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
          Here&apos;s what&apos;s happening with {provider.business_name}.
        </p>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {dashboardStats.map((stat, index) => {
          const Icon = statIcons[index];
          return <StatCard key={stat.title} stat={stat} icon={Icon} />;
        })}
      </div>

      <ActivityChart bookings={bookings} />
      <RecentBookings bookings={bookings} />
    </div>
  );
}
