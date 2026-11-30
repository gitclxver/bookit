"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Menu,
  Bell,
  ChevronDown,
  Check,
  CalendarClock,
  Clock,
  CheckCheck,
} from "lucide-react";

import { useCurrentProvider } from "@/hooks/use-current-provider";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { initialBookings } from "@/lib/mock-data";
import type { Booking } from "@/types";

interface HeaderProps {
  onMenuClick: () => void;
}

const EMPTY_IDS: string[] = [];

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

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

export default function Header({ onMenuClick }: HeaderProps) {
  const [showProviders, setShowProviders] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const {
    providers,
    currentProvider,
    setCurrentProvider,
    isLoaded: providerLoaded,
  } = useCurrentProvider();

  const [bookings] = useLocalStorage<Booking[]>(
    "bookit_bookings",
    initialBookings,
  );

  const [readIds, setReadIds] = useLocalStorage<string[]>(
    "bookit_read_notifications",
    EMPTY_IDS,
  );

  const todayString = useTodayString();

  const providerBookings = bookings.filter(
    (booking) => booking.providerId === currentProvider.id,
  );

  const notifications = todayString
    ? providerBookings
        .filter((booking) => {
          if (booking.bookingStatus === "PENDING") return true;

          return (
            booking.bookingStatus === "CONFIRMED" && booking.date >= todayString
          );
        })
        .sort((a, b) =>
          `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
        )
        .map((booking) => ({
          id: `${booking.id}-${booking.bookingStatus}`,
          booking,
          title:
            booking.bookingStatus === "PENDING"
              ? "Booking requires confirmation"
              : "Upcoming appointment",
          description: `${booking.customerName} · ${booking.serviceName}`,
        }))
    : [];

  const unreadCount = notifications.filter(
    (notification) => !readIds.includes(notification.id),
  ).length;

  function markAsRead(id: string) {
    setReadIds((previous) =>
      previous.includes(id) ? previous : [...previous, id],
    );
  }

  function markAllAsRead() {
    setReadIds((previous) => [
      ...new Set([
        ...previous,
        ...notifications.map((notification) => notification.id),
      ]),
    ]);
  }

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div>
          <p className="text-sm font-semibold text-slate-900">
            Provider Workspace
          </p>
          <p className="hidden text-xs text-slate-500 sm:block">
            Manage your business and appointments
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProviders(false);
            }}
            aria-label="Notifications"
            className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Bell size={21} />

            {todayString !== null && unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Notifications
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {unreadCount} unread
                  </p>
                </div>

                <button
                  type="button"
                  onClick={markAllAsRead}
                  disabled={unreadCount === 0}
                  className="flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckCheck size={15} />
                  Mark all read
                </button>
              </div>

              <div className="max-h-96 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <Bell size={24} className="mx-auto text-slate-300" />
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      You&apos;re all caught up
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      New booking activity will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notification) => {
                    const isRead = readIds.includes(notification.id);

                    return (
                      <button
                        type="button"
                        key={notification.id}
                        onClick={() => markAsRead(notification.id)}
                        className={`flex w-full gap-3 border-b border-slate-100 px-4 py-4 text-left transition hover:bg-slate-50 ${
                          isRead ? "bg-white" : "bg-blue-50/60"
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                          {notification.booking.bookingStatus === "PENDING" ? (
                            <Clock size={17} />
                          ) : (
                            <CalendarClock size={17} />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800">
                            {notification.title}
                          </p>
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {notification.description}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {notification.booking.date} at{" "}
                            {notification.booking.startTime}
                          </p>
                        </div>

                        {!isRead && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-100 px-4 py-3">
                <p className="text-center text-xs text-slate-400">
                  {providerLoaded
                    ? `Showing activity for ${currentProvider.name}`
                    : "Showing activity"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Provider selector */}
        <div className="relative border-l border-slate-200 pl-3 sm:pl-5">
          {providerLoaded ? (
            <button
              type="button"
              onClick={() => {
                setShowProviders(!showProviders);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2 rounded-xl p-1.5 text-left hover:bg-slate-50 sm:gap-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
                {getInitials(currentProvider.name)}
              </div>

              <div className="hidden min-w-0 sm:block">
                <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
                  {currentProvider.name}
                </p>
                <p className="max-w-40 truncate text-xs text-slate-500">
                  @{currentProvider.username}
                </p>
              </div>

              <ChevronDown
                size={16}
                className="hidden text-slate-400 sm:block"
              />
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl p-1.5 sm:gap-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200" />
              <div className="hidden min-w-0 sm:block">
                <div className="h-4 w-24 rounded bg-slate-200" />
                <div className="mt-1 h-3 w-16 rounded bg-slate-200" />
              </div>
            </div>
          )}

          {providerLoaded && showProviders && (
            <div className="absolute right-0 top-14 z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
              <div className="px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Switch workspace
                </p>
              </div>

              {providers
                .filter((provider) => provider.isActive)
                .map((provider) => {
                  const selected = provider.id === currentProvider.id;

                  return (
                    <button
                      type="button"
                      key={provider.id}
                      onClick={() => {
                        setCurrentProvider(provider.id);
                        setShowProviders(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50 ${
                        selected ? "bg-blue-50" : ""
                      }`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                        {getInitials(provider.name)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {provider.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          @{provider.username}
                        </p>
                      </div>

                      {selected && (
                        <Check size={17} className="text-blue-600" />
                      )}
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
