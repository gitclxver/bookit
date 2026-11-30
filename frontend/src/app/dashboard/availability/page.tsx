"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  CalendarDays,
  Coffee,
  Check,
  Info,
  AlertCircle,
  Save,
} from "lucide-react";

import { useLocalStorage } from "@/hooks/use-local-storage";
import { useCurrentProvider } from "@/hooks/use-current-provider";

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

interface ProviderAvailability {
  providerId: string;
  slotInterval: number;
  days: DayAvailability[];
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

function createDefaultSchedule(providerId: string): ProviderAvailability {
  return {
    providerId,
    slotInterval: 30,
    days: DAYS.map(({ key }) => ({
      day: key,
      isAvailable: key !== "SUNDAY",
      startTime: "09:00",
      endTime: key === "SATURDAY" ? "13:00" : "17:00",
      breakEnabled: false,
      breakStart: "12:00",
      breakEnd: "13:00",
    })),
  };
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

  if (start === null || end === null) {
    return "Please enter both opening and closing times.";
  }

  if (start >= end) {
    return "Closing time must be after opening time.";
  }

  if (day.breakEnabled) {
    const breakStart = toMinutes(day.breakStart);
    const breakEnd = toMinutes(day.breakEnd);

    if (breakStart === null || breakEnd === null) {
      return "Please enter both break start and end times.";
    }

    if (breakStart >= breakEnd) {
      return "Break end must be after break start.";
    }

    if (breakStart < start || breakEnd > end) {
      return "Break must fall within working hours.";
    }
  }

  return null;
}

function getWorkingHours(day: DayAvailability): number {
  if (!day.isAvailable || getDayError(day)) return 0;

  const start = toMinutes(day.startTime)!;
  const end = toMinutes(day.endTime)!;

  let minutes = end - start;

  if (day.breakEnabled) {
    const breakStart = toMinutes(day.breakStart)!;
    const breakEnd = toMinutes(day.breakEnd)!;

    minutes -= breakEnd - breakStart;
  }

  return minutes / 60;
}

export default function AvailabilityPage() {
  const { currentProvider, isLoaded: providerLoaded } = useCurrentProvider();

  const [availability, setAvailability, availabilityLoaded] = useLocalStorage<
    ProviderAvailability[]
  >("bookit_availability", []);

  const [draftSchedule, setDraftSchedule] =
    useState<ProviderAvailability | null>(null);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [justSaved, setJustSaved] = useState(false);

  // Sync the schedule when provider and storage data load.
  useEffect(() => {
    if (!providerLoaded || !availabilityLoaded) return;

    const saved = availability.find(
      (schedule) => schedule.providerId === currentProvider.id,
    );

    if (saved) {
      setDraftSchedule(saved);
    } else {
      const initial = createDefaultSchedule(currentProvider.id);

      setAvailability((prev) => [...prev, initial]);
      setDraftSchedule(initial);
    }

    setHasUnsavedChanges(false);
  }, [providerLoaded, availabilityLoaded, currentProvider.id]);

  const schedule = useMemo(
    () => draftSchedule ?? createDefaultSchedule(currentProvider.id),
    [draftSchedule, currentProvider.id],
  );

  const totalWorkingHours = schedule.days.reduce(
    (total, day) => total + getWorkingHours(day),
    0,
  );

  const availableDays = schedule.days.filter((day) => day.isAvailable).length;

  const scheduleErrors = schedule.days.filter(
    (day) => getDayError(day) !== null,
  ).length;

  const isValid = scheduleErrors === 0;

  function updateDay(dayKey: DayKey, updates: Partial<DayAvailability>) {
    setDraftSchedule((prev) => {
      const base = prev ?? createDefaultSchedule(currentProvider.id);

      return {
        ...base,
        days: base.days.map((day) =>
          day.day === dayKey ? { ...day, ...updates } : day,
        ),
      };
    });

    setHasUnsavedChanges(true);
    setJustSaved(false);
  }

  function updateSlotInterval(value: number) {
    setDraftSchedule((prev) => {
      const base = prev ?? createDefaultSchedule(currentProvider.id);

      return {
        ...base,
        slotInterval: value,
      };
    });

    setHasUnsavedChanges(true);
    setJustSaved(false);
  }

  function handleSaveSchedule() {
    if (!isValid || !draftSchedule) return;

    setAvailability((previous) => {
      const exists = previous.some(
        (item) => item.providerId === currentProvider.id,
      );

      if (!exists) {
        return [...previous, draftSchedule];
      }

      return previous.map((item) =>
        item.providerId === currentProvider.id ? draftSchedule : item,
      );
    });

    setHasUnsavedChanges(false);
    setJustSaved(true);

    setTimeout(() => setJustSaved(false), 3000);
  }

  if (!providerLoaded || !availabilityLoaded || !draftSchedule) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 w-64 rounded-xl bg-slate-100" />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-24 rounded-2xl bg-slate-100" />
          <div className="h-24 rounded-2xl bg-slate-100" />
          <div className="h-24 rounded-2xl bg-slate-100" />
        </div>

        <div className="h-96 rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="w-full space-y-7">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-blue-600">Scheduling</p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Availability
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Configure when {currentProvider.name} is available to accept
            appointments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {justSaved && !hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
              <Check size={16} />
              Saved
            </span>
          )}

          {hasUnsavedChanges && (
            <span className="text-xs font-medium text-amber-600">
              Unsaved changes
            </span>
          )}

          <button
            type="button"
            onClick={handleSaveSchedule}
            disabled={!isValid || !hasUnsavedChanges}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Save size={16} />
            Update schedule
          </button>
        </div>
      </div>

      {/* Weekly overview */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">Available days</p>

            <CalendarDays size={18} className="text-slate-400" />
          </div>

          <p className="mt-3 text-2xl font-bold text-slate-900">
            {availableDays}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              / 7 days
            </span>
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Days accepting appointments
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
            {totalWorkingHours.toFixed(1)}
            <span className="ml-1.5 text-sm font-normal text-slate-400">
              hours
            </span>
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Excluding scheduled breaks
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Schedule status
            </p>

            {isValid ? (
              <Check size={18} className="text-emerald-500" />
            ) : (
              <AlertCircle size={18} className="text-amber-500" />
            )}
          </div>

          <p
            className={`mt-3 text-xl font-bold ${
              isValid ? "text-emerald-700" : "text-amber-600"
            }`}
          >
            {isValid ? "Valid schedule" : `${scheduleErrors} issue(s) to fix`}
          </p>

          <p className="mt-1 text-xs text-slate-400">
            {isValid
              ? "Your working hours are configured correctly"
              : "Review the highlighted days below"}
          </p>
        </div>
      </div>

      {/* Weekly working hours */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <CalendarDays size={20} />
            </div>

            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Weekly working hours
              </h2>

              <p className="mt-0.5 text-sm text-slate-500">
                Set the days and times when customers can book appointments.
              </p>
            </div>
          </div>

          <span className="text-xs font-medium text-slate-400">
            {availableDays} of 7 days active
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {schedule.days.map((day) => {
            const label =
              DAYS.find((item) => item.key === day.day)?.label ?? day.day;

            const error = getDayError(day);

            return (
              <div
                key={day.day}
                className={`px-5 py-5 transition-colors sm:px-6 ${
                  day.isAvailable ? "bg-white" : "bg-slate-50/50"
                }`}
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-10">
                  {/* Day and availability toggle */}
                  <div className="flex w-full items-center justify-between lg:w-48 lg:shrink-0 lg:pt-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {label}
                      </p>

                      <p
                        className={`mt-1 text-xs font-medium ${
                          day.isAvailable
                            ? "text-emerald-600"
                            : "text-slate-400"
                        }`}
                      >
                        {day.isAvailable ? "Open" : "Closed"}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={day.isAvailable}
                      aria-label={`Toggle ${label} availability`}
                      onClick={() =>
                        updateDay(day.day, {
                          isAvailable: !day.isAvailable,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                        day.isAvailable ? "bg-blue-600" : "bg-slate-200"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                          day.isAvailable ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Working hours and breaks */}
                  {day.isAvailable ? (
                    <div className="min-w-0 flex-1 space-y-4">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] md:items-end">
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
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                          />
                        </div>

                        <span className="hidden pb-3 text-sm text-slate-400 md:block">
                          to
                        </span>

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
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                          />
                        </div>

                        <div className="flex h-[46px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
                          <div className="flex items-center gap-2">
                            <Coffee size={16} className="text-slate-500" />

                            <span className="text-xs font-medium text-slate-700">
                              Break
                            </span>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={day.breakEnabled}
                            aria-label={`Toggle ${label} break`}
                            onClick={() =>
                              updateDay(day.day, {
                                breakEnabled: !day.breakEnabled,
                              })
                            }
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 ${
                              day.breakEnabled ? "bg-blue-600" : "bg-slate-300"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                                day.breakEnabled
                                  ? "translate-x-4"
                                  : "translate-x-1"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Expandable break controls */}
                      {day.breakEnabled && (
                        <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 p-4">
                          <div className="mb-3 flex items-center gap-2">
                            <Coffee size={15} className="text-slate-500" />

                            <p className="text-xs font-semibold text-slate-700">
                              Break period
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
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
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>

                            <span className="hidden pb-3 text-xs text-slate-400 sm:block">
                              to
                            </span>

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
                                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {error && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <AlertCircle size={14} />
                          {error}
                        </p>
                      )}

                      {!error && (
                        <p className="text-xs text-slate-400">
                          {getWorkingHours(day).toFixed(1)} working hours
                          {day.breakEnabled ? " · Break excluded" : ""}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-1 items-center lg:pt-3">
                      <p className="text-sm text-slate-400">
                        Unavailable — no appointments accepted on {label}s.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Booking intervals */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Clock size={20} />
            </div>

            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Booking intervals
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Control how frequently customers can start an appointment.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64">
            <label className="mb-2 block text-xs font-medium text-slate-500">
              Appointment start interval
            </label>

            <select
              value={schedule.slotInterval}
              onChange={(event) =>
                updateSlotInterval(Number(event.target.value))
              }
              aria-label="Appointment start interval"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-800 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            >
              <option value={15}>Every 15 minutes</option>

              <option value={30}>Every 30 minutes</option>

              <option value={60}>Every 60 minutes</option>
            </select>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3">
          <p className="text-xs leading-relaxed text-slate-500">
            Customers will see available appointment start times at{" "}
            {schedule.slotInterval}-minute intervals during your configured
            working hours.
          </p>
        </div>
      </section>

      {/* Information */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
        <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />

        <div>
          <p className="text-sm font-semibold text-blue-950">
            How availability works
          </p>

          <p className="mt-1 text-sm leading-relaxed text-blue-900/80">
            Your working hours define when customers can request appointments,
            and breaks block bookings during those windows. Service duration
            determines how long each booking occupies your calendar, while the
            booking interval determines the available appointment start times.
          </p>
        </div>
      </div>
    </div>
  );
}
