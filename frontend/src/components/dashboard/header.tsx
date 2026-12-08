"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Menu,
  Bell,
  CheckCheck,
  ChevronRight,
  CreditCard,
  CalendarClock,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatWhen } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import type { Notification } from "@/types/api";

interface HeaderProps {
  onMenuClick: () => void;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function notificationDestination(notification: Notification): string {
  const text = `${notification.title} ${notification.message}`;
  if (
    notification.notification_type === "PAYMENT" ||
    /\b(payment|deposit|refund|wallet|eft|easywallet|ewallet)\b/i.test(text)
  ) {
    return "/dashboard/payments";
  }
  if (/\b(availability|schedule|hours|exception)\b/i.test(text)) {
    return "/dashboard/availability";
  }
  if (/\b(service|pricing)\b/i.test(text)) {
    return "/dashboard/services";
  }
  if (/\b(settings|verify|email|profile|rules|account)\b/i.test(text)) {
    return "/dashboard/settings";
  }
  return "/dashboard/bookings";
}

export default function Header({ onMenuClick }: HeaderProps) {
  const router = useRouter();
  const { token, provider } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .notifications(token)
      .then((items) => {
        if (active) setNotifications(items);
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  async function markAsRead(id: number) {
    if (!token) return;
    setNotifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, is_read: true } : item,
      ),
    );
    try {
      await api.markNotificationRead(token, id);
    } catch {
      setNotifications((current) =>
        current.map((item) =>
          item.id === id ? { ...item, is_read: false } : item,
        ),
      );
    }
  }

  function handleNotificationClick(notification: Notification) {
    if (!notification.is_read) {
      void markAsRead(notification.id);
    }
    setOpen(false);
    router.push(notificationDestination(notification));
  }

  async function markAllAsRead() {
    if (!token) return;
    const unread = notifications.filter((item) => !item.is_read);
    setNotifications((current) =>
      current.map((item) => ({ ...item, is_read: true })),
    );
    await Promise.all(
      unread.map((item) =>
        api.markNotificationRead(token, item.id).catch(() => null),
      ),
    );
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:h-20 sm:px-8">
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
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label="Notifications"
            className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Bell size={21} />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {open && (
            <div className="absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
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
                      Booking and payment activity will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notification) => (
                    <button
                      type="button"
                      key={notification.id}
                      onClick={() => handleNotificationClick(notification)}
                      className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-4 text-left transition hover:bg-slate-50 ${
                        notification.is_read ? "bg-white" : "bg-blue-50/60"
                      }`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                        {notification.notification_type === "PAYMENT" ? (
                          <CreditCard size={17} />
                        ) : (
                          <CalendarClock size={17} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800">
                          {notification.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {notification.message}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatWhen(notification.created_at)}
                        </p>
                      </div>
                      <div className="mt-1 flex shrink-0 items-center gap-1.5">
                        {!notification.is_read && (
                          <span className="h-2 w-2 rounded-full bg-blue-600" />
                        )}
                        <ChevronRight size={15} className="text-slate-300" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 border-l border-slate-200 pl-3 sm:pl-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">
            {getInitials(provider?.business_name ?? "BookIt")}
          </div>
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-40 truncate text-sm font-semibold text-slate-800">
              {provider?.business_name}
            </p>
            <p className="max-w-40 truncate text-xs text-slate-500">
              @{provider?.username}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
