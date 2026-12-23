"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Coffee, Copy, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { clock, todayInputValue } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import BrandLoader from "@/components/ui/brand-loader";
import type { AvailabilityWindow, PublicException } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";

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

const CLOCK_FIELD =
  "min-w-0 flex-1 rounded-xl border border-slate-200 bg-surface px-3 py-2.5 text-sm outline-none focus:border-blue-500 sm:w-28 sm:flex-none";

const longDate = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString("en", {
    weekday: "short",
    day: "numeric",
    month: "long",
  });

const nextDate = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return todayInputValue(date);
};

function hoursLabel(hours: number) {
  return `${Number(hours.toFixed(2))} hour${hours === 1 ? "" : "s"}`;
}

export default function AvailabilityPage() {
  const { token, provider } = useAuth();
  const [days, setDays] = useState<DayAvailability[] | null>(null);
  const [savedDays, setSavedDays] = useState<DayAvailability[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [exceptions, setExceptions] = useState<PublicException[]>([]);
  const [exceptionDate, setExceptionDate] = useState(todayInputValue());
  const [closed, setClosed] = useState(true);
  const [exceptionStart, setExceptionStart] = useState("09:00");
  const [exceptionEnd, setExceptionEnd] = useState("13:00");
  const [exceptionNote, setExceptionNote] = useState("");

  useEffect(() => {
    if (!token || !provider) return;
    let active = true;
    Promise.all([
      api.availability(token),
      api.publicAvailability(provider.username, todayInputValue(), 60),
    ])
      .then(([windows, publicSchedule]) => {
        if (!active) return;
        const next = windows.length === 0 ? emptyDays() : windowsToDays(windows);
        setDays(next);
        setSavedDays(next);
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
        setSavedDays(emptyDays());
      });
    return () => {
      active = false;
    };
  }, [token, provider]);

  if (!provider || days === null) {
    return <BrandLoader inline />;
  }

  const openDays = days.filter((day) => day.isAvailable);
  const isValid = days.every((day) => getDayError(day) === null);
  const dirty = JSON.stringify(days) !== JSON.stringify(savedDays);
  const totalHours = days.reduce((sum, day) => sum + getWorkingHours(day), 0);
  const upcoming = [...exceptions].sort((a, b) => a.date.localeCompare(b.date));

  function updateDay(dayKey: DayKey, updates: Partial<DayAvailability>) {
    setMessage("");
    setDays((current) =>
      (current ?? []).map((day) =>
        day.day === dayKey ? { ...day, ...updates } : day,
      ),
    );
  }

  function copyToOpenDays(source: DayAvailability) {
    setMessage("");
    setDays((current) =>
      (current ?? []).map((day) =>
        day.isAvailable ? { ...source, day: day.day } : day,
      ),
    );
  }

  function openWeekdays() {
    setMessage("");
    setDays(
      emptyDays().map((day, index) => ({ ...day, isAvailable: index < 5 })),
    );
  }

  async function run(work: () => Promise<string>, failure: string) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      setMessage(await work());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : failure);
    } finally {
      setPending(false);
    }
  }

  function saveHours() {
    if (!token || !days || !isValid) return;
    void run(async () => {
      const windows = await api.replaceAvailability(token, daysToWindows(days));
      const next = windows.length === 0 ? emptyDays() : windowsToDays(windows);
      setDays(next);
      setSavedDays(next);
      return "Your hours are saved.";
    }, "Could not save your hours.");
  }

  async function reloadExceptions(username: string) {
    const result = await api.publicAvailability(username, todayInputValue(), 60);
    setExceptions(result.exceptions);
  }

  function addException(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !provider) return;
    void run(async () => {
      await api.addException(token, {
        exception_date: exceptionDate,
        is_closed: closed,
        start_time: closed ? null : exceptionStart,
        end_time: closed ? null : exceptionEnd,
        note: exceptionNote.trim() || null,
      });
      await reloadExceptions(provider.username);
      setExceptionNote("");
      return `${longDate(exceptionDate)} is saved.`;
    }, "Could not save that date.");
  }

  function removeException(date: string) {
    if (!token || !provider) return;
    void run(async () => {
      await api.removeException(token, date);
      await reloadExceptions(provider.username);
      return `${longDate(date)} is back to your normal hours.`;
    }, "Could not remove that date.");
  }

  const dayRows = (list: DayAvailability[]) => (
          <ul className="divide-y divide-slate-100">
            {list.map((day) => {
              const label =
                DAYS.find((item) => item.key === day.day)?.label ?? day.day;
              const dayError = getDayError(day);
              return (
                <li key={day.day} className="px-4 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 xl:max-2xl:gap-x-2">
                    <label className="flex w-full cursor-pointer items-center gap-3 sm:w-36">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={day.isAvailable}
                        aria-label={`Open on ${label}`}
                        onClick={() =>
                          updateDay(day.day, { isAvailable: !day.isAvailable })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${day.isAvailable ? "bg-blue-600" : "bg-slate-300"}`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${day.isAvailable ? "translate-x-6" : "translate-x-1"}`}
                        />
                      </button>
                      <span
                        className={`font-semibold ${day.isAvailable ? "text-slate-900" : "text-slate-500"}`}
                      >
                        {label}
                      </span>
                      {!day.isAvailable && (
                        <span className="ml-auto text-sm text-slate-500 sm:ml-0">
                          Closed
                        </span>
                      )}
                    </label>

                    {day.isAvailable && (
                      <>
                        <div className="flex w-full items-center gap-2 text-sm text-slate-500 sm:w-auto">
                          <input
                            type="time"
                            aria-label={`${label} opens`}
                            value={day.startTime}
                            onChange={(event) =>
                              updateDay(day.day, {
                                startTime: event.target.value,
                              })
                            }
                            className={CLOCK_FIELD}
                          />
                          to
                          <input
                            type="time"
                            aria-label={`${label} closes`}
                            value={day.endTime}
                            onChange={(event) =>
                              updateDay(day.day, {
                                endTime: event.target.value,
                              })
                            }
                            className={CLOCK_FIELD}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1 sm:ml-auto xl:max-2xl:gap-0">
                          <button
                            type="button"
                            aria-pressed={day.breakEnabled}
                            title="Break"
                            onClick={() =>
                              updateDay(day.day, {
                                breakEnabled: !day.breakEnabled,
                              })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 xl:max-2xl:px-2 text-sm font-semibold transition ${day.breakEnabled ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100"}`}
                          >
                            <Coffee size={15} />
                            <span className="xl:max-2xl:sr-only">Break</span>
                          </button>
                          {openDays.length > 1 && !dayError && (
                            <button
                              type="button"
                              onClick={() => copyToOpenDays(day)}
                              title="Copy to all: use these hours on every open day"
                              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 xl:max-2xl:px-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50"
                            >
                              <Copy size={15} />
                              <span className="xl:max-2xl:sr-only">Copy to all</span>
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {day.isAvailable && day.breakEnabled && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-500 sm:pl-40">
                      <span className="w-full sm:w-auto">Break from</span>
                      <input
                        type="time"
                        aria-label={`${label} break starts`}
                        value={day.breakStart}
                        onChange={(event) =>
                          updateDay(day.day, { breakStart: event.target.value })
                        }
                        className={CLOCK_FIELD}
                      />
                      to
                      <input
                        type="time"
                        aria-label={`${label} break ends`}
                        value={day.breakEnd}
                        onChange={(event) =>
                          updateDay(day.day, { breakEnd: event.target.value })
                        }
                        className={CLOCK_FIELD}
                      />
                    </div>
                  )}
                  {dayError && (
                    <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-red-600">
                      <AlertCircle size={15} />
                      {dayError}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
  );

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl lg:text-3xl">
          Hours
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {openDays.length === 0
            ? "You are closed every day, so customers cannot book yet."
            : `Open ${openDays.length} day${openDays.length === 1 ? "" : "s"} a week, ${hoursLabel(totalHours)} in total.`}
        </p>
      </div>

      <div aria-live="polite">
        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Weekly hours</h2>
        {openDays.length === 0 && (
          <button
            type="button"
            onClick={openWeekdays}
            className="rounded-full bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            Use weekdays, 9 to 5
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-2">
        <section
          data-tour="hours"
          className="rounded-3xl border border-slate-200 bg-surface"
        >
          {dayRows(days.slice(0, 4))}
        </section>

        <div className="space-y-4 sm:space-y-6">
        <section className="rounded-3xl border border-slate-200 bg-surface">
          {dayRows(days.slice(4))}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-surface p-4 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">
            Days off and special hours
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Change one date without touching your weekly hours. Bookings you
            already have that day stay in place.
          </p>
          <form onSubmit={addException} className="mt-4 space-y-3">
            <input
              type="date"
              required
              aria-label="Date"
              min={todayInputValue()}
              max={nextDate(59)}
              value={exceptionDate}
              onChange={(event) => setExceptionDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
            <div className="flex rounded-full bg-slate-100 p-1 text-sm font-semibold">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={closed === value}
                  onClick={() => setClosed(value)}
                  className={`flex-1 rounded-full py-2 transition ${closed === value ? "bg-blue-600 text-white" : "text-slate-600"}`}
                >
                  {value ? "Day off" : "Special hours"}
                </button>
              ))}
            </div>
            {!closed && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <input
                  type="time"
                  required
                  aria-label="Opens"
                  value={exceptionStart}
                  onChange={(event) => setExceptionStart(event.target.value)}
                  className={CLOCK_FIELD}
                />
                to
                <input
                  type="time"
                  required
                  aria-label="Closes"
                  value={exceptionEnd}
                  onChange={(event) => setExceptionEnd(event.target.value)}
                  className={CLOCK_FIELD}
                />
              </div>
            )}
            <TextInput
              kind="text"
              aria-label="Note"
              maxLength={255}
              value={exceptionNote}
              onChange={(event) => setExceptionNote(event.target.value)}
              placeholder="Note, e.g. Public holiday (customers can see this)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={
                pending || (!closed && exceptionStart >= exceptionEnd)
              }
              className="w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              Save date
            </button>
          </form>
          <ul className="mt-4 divide-y divide-slate-100">
            {upcoming.map((item) => (
              <li key={item.date} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold text-slate-900">
                    {longDate(item.date)}
                  </p>
                  <p className="truncate text-slate-500">
                    {item.is_closed
                      ? "Day off"
                      : `${clock(item.start_time ?? "")} to ${clock(item.end_time ?? "")}`}
                    {item.note ? `, ${item.note}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Remove ${longDate(item.date)}`}
                  onClick={() => removeException(item.date)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                >
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
            {upcoming.length === 0 && (
              <li className="py-3 text-sm text-slate-500">
                Nothing planned in the next 60 days.
              </li>
            )}
          </ul>
        </section>
        </div>
      </div>

      {dirty && (
        <div className="sticky bottom-20 z-20 mx-auto flex max-w-xl items-center gap-2 rounded-full bg-ink p-1.5 pl-5 text-sm text-white shadow-xl transition duration-300 starting:translate-y-4 starting:opacity-0 lg:bottom-6">
          <span className="min-w-0 flex-1 truncate">
            {isValid ? "Unsaved changes" : "Fix the times in red"}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => setDays(savedDays)}
            className="rounded-full px-3 py-2.5 font-semibold text-white/80 hover:text-white"
          >
            Undo
          </button>
          <button
            type="button"
            disabled={!isValid || pending}
            onClick={saveHours}
            className="rounded-full bg-blue-600 px-5 py-2.5 font-semibold transition hover:bg-blue-500 disabled:opacity-50"
          >
            {pending ? "Saving..." : "Save hours"}
          </button>
        </div>
      )}
    </div>
  );
}
