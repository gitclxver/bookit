"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Info,
  Save,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { clock, todayInputValue } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import type { AvailabilityWindow, PublicException } from "@/types/api";

type DayKey =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

interface DayAvailability {
  day: DayKey;
  isAvailable: boolean;
  startTime: string;
  endTime: string;
  breakEnabled: boolean;
  breakStart: string;
  breakEnd: string;
}

const DAYS: { key: DayKey; label: string }[] = [
  { key: "MONDAY", label: "Monday" },
  { key: "TUESDAY", label: "Tuesday" },
  { key: "WEDNESDAY", label: "Wednesday" },
  { key: "THURSDAY", label: "Thursday" },
  { key: "FRIDAY", label: "Friday" },
  { key: "SATURDAY", label: "Saturday" },
  { key: "SUNDAY", label: "Sunday" },
];

function emptyDays(): DayAvailability[] {
  return DAYS.map(({ key }) => ({
    day: key,
    isAvailable: false,
    startTime: "09:00",
    endTime: key === "SATURDAY" ? "13:00" : "17:00",
    breakEnabled: false,
    breakStart: "12:00",
    breakEnd: "13:00",
  }));
}

function toMinutes(time: string): number | null {
  if (!time || !time.includes(":")) return null;
  const [hours, minutes] = time.split(":").map(Number);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function getDayError(day: DayAvailability): string | null {
  if (!day.isAvailable) return null;
  const start = toMinutes(day.startTime);
  const end = toMinutes(day.endTime);
  if (start === null || end === null)
    return "Please enter both opening and closing times.";
  if (start >= end) return "Closing time must be after opening time.";
  if (day.breakEnabled) {
    const breakStart = toMinutes(day.breakStart);
    const breakEnd = toMinutes(day.breakEnd);
    if (breakStart === null || breakEnd === null)
      return "Please enter both break start and end times.";
    if (breakStart >= breakEnd) return "Break end must be after break start.";
    if (breakStart <= start || breakEnd >= end)
      return "Break must fall inside working hours.";
  }
  return null;
}

function getWorkingHours(day: DayAvailability): number {
  if (!day.isAvailable || getDayError(day)) return 0;
  const start = toMinutes(day.startTime)!;
  const end = toMinutes(day.endTime)!;
  let minutes = end - start;
  if (day.breakEnabled) {
    minutes -= toMinutes(day.breakEnd)! - toMinutes(day.breakStart)!;
  }
  return minutes / 60;
}

function windowsToDays(windows: AvailabilityWindow[]): DayAvailability[] {
  return DAYS.map(({ key }, weekday) => {
    const dayWindows = windows
      .filter((window) => window.weekday === weekday)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));

    if (dayWindows.length === 0) {
      return {
        day: key,
        isAvailable: false,
        startTime: "09:00",
        endTime: "17:00",
        breakEnabled: false,
        breakStart: "12:00",
        breakEnd: "13:00",
      };
    }

    if (dayWindows.length === 1) {
      return {
        day: key,
        isAvailable: true,
        startTime: clock(dayWindows[0].start_time),
        endTime: clock(dayWindows[0].end_time),
        breakEnabled: false,
        breakStart: "12:00",
        breakEnd: "13:00",
      };
    }

    return {
      day: key,
      isAvailable: true,
      startTime: clock(dayWindows[0].start_time),
      endTime: clock(dayWindows[dayWindows.length - 1].end_time),
      breakEnabled: true,
      breakStart: clock(dayWindows[0].end_time),
      breakEnd: clock(dayWindows[1].start_time),
    };
  });
}

function daysToWindows(days: DayAvailability[]) {
  return days.flatMap((day, weekday) => {
    if (!day.isAvailable) return [];
    if (day.breakEnabled) {
      return [
        { weekday, start_time: day.startTime, end_time: day.breakStart },
        { weekday, start_time: day.breakEnd, end_time: day.endTime },
      ];
    }
    return [{ weekday, start_time: day.startTime, end_time: day.endTime }];
  });
}

export default function AvailabilityPage() {
  const { token, provider } = useAuth();
  const [days, setDays] = useState<DayAvailability[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [exceptions, setExceptions] = useState<PublicException[]>([]);
  const [exceptionDate, setExceptionDate] = useState(todayInputValue());
  const [closed, setClosed] = useState(true);
  const [exceptionStart, setExceptionStart] = useState("09:00");
  const [exceptionEnd, setExceptionEnd] = useState("13:00");
  const [exceptionNote, setExceptionNote] = useState("");
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmExceptionOpen, setConfirmExceptionOpen] = useState(false);

  async function loadExceptions(username: string) {
    const result = await api.publicAvailability(
      username,
      todayInputValue(),
      60,
    );
    setExceptions(result.exceptions);
  }

  useEffect(() => {
    if (!token || !provider) return;
    let active = true;
    Promise.all([
      api.availability(token),
      api.publicAvailability(provider.username, todayInputValue(), 60),
    ])
      .then(([windows, publicSchedule]) => {
        if (!active) return;
        setDays(windows.length === 0 ? emptyDays() : windowsToDays(windows));
        setDirty(false);
        setExceptions(publicSchedule.exceptions);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load availability.",
        );
        setDays(emptyDays());
      });
    return () => {
      active = false;
    };
  }, [token, provider]);

  const schedule = days ?? [];
  const totalWorkingHours = schedule.reduce(
    (total, day) => total + getWorkingHours(day),
    0,
  );
  const availableDays = schedule.filter((day) => day.isAvailable).length;
  const scheduleErrors = schedule.filter(
    (day) => getDayError(day) !== null,
  ).length;
  const isValid = scheduleErrors === 0;

  const summary = useMemo(
    () => ({ totalWorkingHours, availableDays, isValid, scheduleErrors }),
    [totalWorkingHours, availableDays, isValid, scheduleErrors],
  );

  function updateDay(dayKey: DayKey, updates: Partial<DayAvailability>) {
    setDays((current) =>
      (current ?? []).map((day) =>
        day.day === dayKey ? { ...day, ...updates } : day,
      ),
    );
    setDirty(true);
    setSaved(false);
  }

  async function executeSave() {
    if (!token || !days || !isValid) return;
    setPending(true);
    setError("");
    try {
      const savedWindows = await api.replaceAvailability(
        token,
        daysToWindows(days),
      );
      setDays(
        savedWindows.length === 0 ? emptyDays() : windowsToDays(savedWindows),
      );
      setDirty(false);
      setSaved(true);
      setConfirmSaveOpen(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not save availability.",
      );
      setConfirmSaveOpen(false);
    } finally {
      setPending(false);
    }
  }

  function handleExceptionSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !provider) return;
    setConfirmExceptionOpen(true);
  }

  async function executeException() {
    if (!token || !provider) return;
    setPending(true);
    setError("");
    try {
      await api.addException(token, {
        exception_date: exceptionDate,
        is_closed: closed,
        start_time: closed ? null : exceptionStart,
        end_time: closed ? null : exceptionEnd,
        note: exceptionNote.trim() || null,
      });
      await loadExceptions(provider.username);
      setExceptionNote("");
      setConfirmExceptionOpen(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not add the exception.",
      );
      setConfirmExceptionOpen(false);
    } finally {
      setPending(false);
    }
  }

  if (!provider || days === null) {
    return <p className="text-sm text-slate-500">Loading availability...</p>;
  }

  return (
    <div className="w-full space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-blue-600">Scheduling</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Availability
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Configure when {provider.business_name} accepts appointments.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {saved && !dirty && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
              <Check size={16} />
              Saved
            </span>
          )}
          {dirty && (
            <span className="text-xs font-medium text-amber-600">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={() => setConfirmSaveOpen(true)}
            disabled={!isValid || !dirty || pending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 sm:w-auto"
          >
            <Save size={16} />
            Update schedule
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">Available days</p>
            <CalendarDays size={18} className="text-slate-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {summary.availableDays}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / 7 days
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Weekly working hours
            </p>
            <Clock size={18} className="text-slate-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {summary.totalWorkingHours.toFixed(1)}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              hours
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 xl:col-span-1">
          <p className="text-sm font-medium text-slate-500">Schedule status</p>
          <p
            className={`mt-3 text-xl font-bold ${summary.isValid ? "text-emerald-700" : "text-amber-600"}`}
          >
            {summary.isValid
              ? "Valid schedule"
              : `${summary.scheduleErrors} issue(s) to fix`}
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-5 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Weekly working hours
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            A break is stored as two open windows around the closed period.
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {schedule.map((day) => {
            const label =
              DAYS.find((item) => item.key === day.day)?.label ?? day.day;
            const dayError = getDayError(day);
            return (
              <div
                key={day.day}
                className={`px-5 py-5 sm:px-6 ${day.isAvailable ? "bg-white" : "bg-slate-50/50"}`}
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-10">
                  <div className="flex w-full items-center justify-between lg:w-48 lg:shrink-0 lg:pt-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {label}
                      </p>
                      <p
                        className={`mt-1 text-xs font-medium ${day.isAvailable ? "text-emerald-600" : "text-slate-400"}`}
                      >
                        {day.isAvailable ? "Open" : "Closed"}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={day.isAvailable}
                      onClick={() =>
                        updateDay(day.day, { isAvailable: !day.isAvailable })
                      }
                      className={`relative inline-flex h-6 w-11 items-center rounded-full ${day.isAvailable ? "bg-blue-600" : "bg-slate-200"}`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${day.isAvailable ? "translate-x-6" : "translate-x-1"}`}
                      />
                    </button>
                  </div>
                  {day.isAvailable ? (
                    <div className="min-w-0 flex-1 space-y-4">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <label className="mb-2 block text-xs font-medium text-slate-500">
                            Opening time
                          </label>
                          <input
                            type="time"
                            value={day.startTime}
                            onChange={(event) =>
                              updateDay(day.day, {
                                startTime: event.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="mb-2 block text-xs font-medium text-slate-500">
                            Closing time
                          </label>
                          <input
                            type="time"
                            value={day.endTime}
                            onChange={(event) =>
                              updateDay(day.day, {
                                endTime: event.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-sm text-slate-700">
                        <Coffee size={16} className="text-slate-500" />
                        <input
                          type="checkbox"
                          checked={day.breakEnabled}
                          onChange={(event) =>
                            updateDay(day.day, {
                              breakEnabled: event.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-blue-600"
                        />
                        Break
                      </label>
                      {day.breakEnabled && (
                        <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-2 block text-xs font-medium text-slate-500">
                              Break starts
                            </label>
                            <input
                              type="time"
                              value={day.breakStart}
                              onChange={(event) =>
                                updateDay(day.day, {
                                  breakStart: event.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-2 block text-xs font-medium text-slate-500">
                              Break ends
                            </label>
                            <input
                              type="time"
                              value={day.breakEnd}
                              onChange={(event) =>
                                updateDay(day.day, {
                                  breakEnd: event.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
                            />
                          </div>
                        </div>
                      )}
                      {dayError && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <AlertCircle size={14} />
                          {dayError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 lg:pt-3">
                      Unavailable on {label}s.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Date exceptions
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Close a date or replace that day&apos;s hours. The next 60 days
          already saved are listed below.
        </p>
        <form
          onSubmit={handleExceptionSubmit}
          className="mt-5 grid gap-4 md:grid-cols-2"
        >
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-500">
              Date
            </label>
            <input
              type="date"
              required
              value={exceptionDate}
              onChange={(event) => setExceptionDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
            />
          </div>
          <label className="flex items-end gap-2 pb-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={closed}
              onChange={(event) => setClosed(event.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            Closed for the whole day
          </label>
          {!closed && (
            <>
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-500">
                  Opens
                </label>
                <input
                  type="time"
                  required
                  value={exceptionStart}
                  onChange={(event) => setExceptionStart(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-500">
                  Closes
                </label>
                <input
                  type="time"
                  required
                  value={exceptionEnd}
                  onChange={(event) => setExceptionEnd(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                />
              </div>
            </>
          )}
          <div className="md:col-span-2">
            <label className="mb-2 block text-xs font-medium text-slate-500">
              Note
            </label>
            <input
              value={exceptionNote}
              onChange={(event) => setExceptionNote(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60 md:w-auto"
            >
              Add exception
            </button>
          </div>
        </form>
        <div className="mt-6 divide-y divide-slate-100">
          {exceptions.length === 0 && (
            <p className="text-sm text-slate-500">
              No exceptions in the next 60 days.
            </p>
          )}
          {exceptions.map((item) => (
            <div
              key={`${item.date}-${item.note ?? ""}`}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <p className="font-medium text-slate-800">{item.date}</p>
              <p className="text-slate-500">
                {item.is_closed
                  ? "Closed"
                  : `${item.start_time ? clock(item.start_time) : ""} – ${item.end_time ? clock(item.end_time) : ""}`}
                {item.note ? ` · ${item.note}` : ""}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
        <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />
        <p className="text-sm leading-relaxed text-blue-900/80">
          Weekly hours decide which slots can be booked. Exceptions override a
          single date. Booking rules for deposits, notice, and cancellation live
          in Settings.
        </p>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Update weekly working hours?"
        description={`This replaces your active weekly schedule (${summary.availableDays} open day(s), ${summary.totalWorkingHours.toFixed(1)} hours/week) for future customer bookings.`}
        confirmLabel="Update schedule"
        tone="primary"
        pending={pending}
        onConfirm={executeSave}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmDialog
        open={confirmExceptionOpen}
        title={`Add availability exception for ${exceptionDate}?`}
        description={
          closed
            ? `This will mark ${exceptionDate} as closed for the whole day.`
            : `This will override ${exceptionDate} hours to ${exceptionStart} – ${exceptionEnd}.`
        }
        confirmLabel="Add exception"
        tone={closed ? "warning" : "primary"}
        pending={pending}
        onConfirm={executeException}
        onCancel={() => setConfirmExceptionOpen(false)}
      />
    </div>
  );
}
