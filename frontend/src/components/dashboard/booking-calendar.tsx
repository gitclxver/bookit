"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  bookingExtras,
  bookingStatusClass,
  clock,
  endTime,
  money,
  titleCase,
  todayInputValue,
} from "@/lib/format";
import Modal from "@/components/ui/modal";
import { DEMO_BOOKING_ID } from "@/components/dashboard/tour";
import type { Booking } from "@/types/api";

const HOUR_PX = 56;

const parse = (day: string) => new Date(`${day}T12:00:00`);
const toDay = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

function addDays(day: string, amount: number) {
  const date = parse(day);
  date.setDate(date.getDate() + amount);
  return toDay(date);
}

function weekOf(day: string) {
  const monday = addDays(day, -((parse(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

function minutes(time: string) {
  const [h, m] = clock(time).split(":").map(Number);
  return h * 60 + m;
}

const label = (day: string, options: Intl.DateTimeFormatOptions) =>
  parse(day).toLocaleDateString("en", options);

const blockClass = (status: string) =>
  status === "CONFIRMED"
    ? "border-blue-600 bg-blue-100 text-slate-900"
    : status === "COMPLETED"
      ? "border-slate-300 bg-slate-100 text-slate-600"
      : "border-amber-400 bg-amber-50 text-amber-900";

function layOut(bookings: Booking[]) {
  const groups: { ends: number[]; items: { booking: Booking; lane: number }[] }[] =
    [];
  for (const booking of bookings) {
    const start = minutes(booking.start_time);
    let group = groups.at(-1);
    if (!group || Math.max(...group.ends) <= start) {
      group = { ends: [], items: [] };
      groups.push(group);
    }
    const free = group.ends.findIndex((end) => end <= start);
    const lane = free === -1 ? group.ends.length : free;
    group.ends[lane] = start + booking.duration_minutes;
    group.items.push({ booking, lane });
  }
  return groups.flatMap(({ ends, items }) =>
    items.map((item) => ({ ...item, lanes: ends.length })),
  );
}

function TimeGrid({
  days,
  byDay,
  onOpen,
}: {
  days: string[];
  byDay: (day: string) => Booking[];
  onOpen: (booking: Booking) => void;
}) {
  const shown = days.flatMap(byDay);
  const first = Math.min(
    8,
    ...shown.map((b) => Math.floor(minutes(b.start_time) / 60)),
  );
  const last = Math.min(
    24,
    Math.max(
      17,
      ...shown.map((b) =>
        Math.ceil((minutes(b.start_time) + b.duration_minutes) / 60),
      ),
    ),
  );
  const hours = Array.from({ length: last - first }, (_, i) => first + i);
  const now = new Date();
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60 - first) * HOUR_PX;
  const today = todayInputValue();

  return (
    <div className="flex">
      <div aria-hidden className="w-12 shrink-0">
        {hours.map((hour) => (
          <div
            key={hour}
            style={{ height: HOUR_PX }}
            className="-translate-y-2 pr-2 text-right text-[11px] text-slate-400 first:translate-y-0"
          >
            {String(hour).padStart(2, "0")}:00
          </div>
        ))}
      </div>
      {days.map((day) => (
        <div
          key={day}
          className="relative min-w-0 flex-1 border-l border-slate-100"
          style={{ height: hours.length * HOUR_PX }}
        >
          {hours.map((hour) => (
            <div
              key={hour}
              style={{ height: HOUR_PX }}
              className="border-t border-slate-100"
            />
          ))}
          {day === today && nowTop >= 0 && nowTop <= hours.length * HOUR_PX && (
            <div
              aria-hidden
              style={{ top: nowTop }}
              className="absolute inset-x-0 z-10 h-0.5 bg-blush-200"
            />
          )}
          {layOut(byDay(day)).map(({ booking, lane, lanes }) => {
            const start = minutes(booking.start_time);
            const end = Math.min(start + booking.duration_minutes, 24 * 60);
            return (
              <button
                key={booking.id}
                type="button"
                data-tour={
                  booking.id === DEMO_BOOKING_ID ? "demo-slot" : undefined
                }
                onClick={() => onOpen(booking)}
                style={{
                  top: (start / 60 - first) * HOUR_PX + 1,
                  height: Math.max(((end - start) / 60) * HOUR_PX - 2, 24),
                  left: `${(lane / lanes) * 100}%`,
                  width: `${100 / lanes}%`,
                }}
                className={`absolute overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-xs leading-4 transition hover:brightness-95 ${blockClass(booking.status)}`}
              >
                <strong className="block truncate">
                  {booking.customer_name ?? booking.service_name}
                </strong>
                <span className="block truncate opacity-80">
                  {clock(booking.start_time)} {booking.service_name}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export default function BookingCalendar({ bookings }: { bookings: Booking[] }) {
  const today = todayInputValue();
  const [day, setDay] = useState(today);
  const [view, setView] = useState<"day" | "week">("day");
  const [opened, setOpened] = useState<Booking | null>(null);

  const week = weekOf(day);
  const byDay = (value: string) =>
    bookings
      .filter(
        (b) =>
          b.date === value &&
          b.status !== "CANCELLED" &&
          b.status !== "REJECTED",
      )
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const count = byDay(day).length;
  const step = view === "day" ? 1 : 7;

  return (
    <section
      data-tour="calendar"
      className="rounded-3xl border border-slate-200 bg-surface p-3 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="px-1">
          <h2 className="text-lg font-bold text-slate-900">
            {view === "day"
              ? label(day, { weekday: "long", day: "numeric", month: "long" })
              : `${label(week[0], { day: "numeric", month: "short" })} to ${label(week[6], { day: "numeric", month: "short" })}`}
          </h2>
          {view === "day" && (
            <p className="text-xs text-slate-500">
              {count === 0
                ? "Nothing booked"
                : `${count} booking${count === 1 ? "" : "s"}`}
            </p>
          )}
        </div>
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={view === "day" ? "Previous day" : "Previous week"}
              onClick={() => setDay(addDays(day, -step))}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              disabled={day === today}
              onClick={() => setDay(today)}
              className="h-10 rounded-full px-1.5 text-sm min-[360px]:px-3 font-semibold text-blue-600 hover:bg-blue-50 disabled:text-slate-400 disabled:hover:bg-transparent"
            >
              Today
            </button>
            <button
              type="button"
              aria-label={view === "day" ? "Next day" : "Next week"}
              onClick={() => setDay(addDays(day, step))}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="flex rounded-full bg-slate-100 p-1 text-sm font-semibold">
            {(["day", "week"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={`rounded-full px-3 py-1.5 transition min-[360px]:px-4 ${view === id ? "bg-blue-600 text-white" : "text-slate-600"}`}
              >
                {titleCase(id)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        className={`mt-4 flex gap-1 ${view === "week" ? "hidden md:flex md:gap-0 md:pl-12" : ""}`}
      >
        {week.map((value) => (
          <button
            key={value}
            type="button"
            aria-label={label(value, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
            aria-current={value === today ? "date" : undefined}
            onClick={() => {
              setDay(value);
              setView("day");
            }}
            className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-2 transition ${
              view === "day" && value === day
                ? "bg-blue-600 text-white"
                : value === today
                  ? "text-blue-600 hover:bg-blue-50"
                  : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span className="text-[11px] opacity-80">
              {label(value, { weekday: "short" })}
            </span>
            <strong className="text-sm">{parse(value).getDate()}</strong>
            <span
              className={`h-1.5 w-1.5 rounded-full ${byDay(value).length > 0 ? "bg-current" : ""}`}
            />
          </button>
        ))}
      </div>

      <div className="mt-4">
        {view === "day" ? (
          <TimeGrid days={[day]} byDay={byDay} onOpen={setOpened} />
        ) : (
          <>
            <div className="hidden md:block">
              <TimeGrid days={week} byDay={byDay} onOpen={setOpened} />
            </div>
            <div className="divide-y divide-slate-100 md:hidden">
              {week.map((value) => (
                <div key={value} className="flex gap-3 py-3">
                  <div
                    className={`w-10 shrink-0 text-center ${value === today ? "text-blue-600" : "text-slate-700"}`}
                  >
                    <span className="block text-[11px]">
                      {label(value, { weekday: "short" })}
                    </span>
                    <strong>{parse(value).getDate()}</strong>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {byDay(value).map((booking) => (
                      <button
                        key={booking.id}
                        type="button"
                        onClick={() => setOpened(booking)}
                        className={`flex w-full items-center gap-2 rounded-lg border-l-4 px-3 py-2.5 text-left text-sm ${blockClass(booking.status)}`}
                      >
                        <strong className="shrink-0">
                          {clock(booking.start_time)}
                        </strong>
                        <span className="truncate">
                          {booking.customer_name ?? booking.service_name}
                        </span>
                      </button>
                    ))}
                    {byDay(value).length === 0 && (
                      <p className="py-2.5 text-xs text-slate-400">Free</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <Modal
        open={opened !== null}
        size="md"
        icon={CalendarDays}
        title={opened?.service_name ?? ""}
        subtitle={
          opened
            ? `${label(opened.date, { weekday: "long", day: "numeric", month: "long" })}, ${clock(opened.start_time)} to ${endTime(opened.start_time, opened.duration_minutes)}`
            : ""
        }
        onClose={() => setOpened(null)}
      >
        {opened && (
          <div className="space-y-5">
            <dl className="space-y-3 text-sm">
              {[
                ["Customer", opened.customer_name],
                ["Phone", opened.customer_phone],
                ["Booking", bookingExtras(opened)],
                [
                  "Total",
                  opened.series_reference
                    ? `Included in ${opened.series_reference}`
                    : money(opened.total_price, opened.currency),
                ],
                ["Payment", titleCase(opened.payment_status)],
                ["Notes", opened.notes],
              ]
                .filter(([, value]) => value)
                .map(([name, value]) => (
                  <div key={name} className="flex justify-between gap-4">
                    <dt className="text-slate-500">{name}</dt>
                    <dd className="min-w-0 break-words text-right font-semibold text-slate-900">
                      {value}
                    </dd>
                  </div>
                ))}
            </dl>
            <div className="flex items-center justify-between gap-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${bookingStatusClass(opened.status)}`}
              >
                {titleCase(opened.status)}
              </span>
              {opened.id !== DEMO_BOOKING_ID && (
                <Link
                  href={`/dashboard/bookings?ref=${encodeURIComponent(opened.reference)}`}
                  className="rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Manage booking
                </Link>
              )}
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
