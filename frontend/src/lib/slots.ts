import { formatDuration } from "@/lib/format";
import type {
  PublicAvailability,
  PublicBookingRules,
  PublicException,
} from "@/types/api";

export function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.slice(0, 5).split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function toIsoDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/**
 * Backend stores weekday as Monday=0 ... Sunday=6 (Python date.weekday()).
 */
export function pythonWeekday(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  const local = new Date(year, month - 1, day);
  return (local.getDay() + 6) % 7;
}

/**
 * Returns a UTC-comparable timestamp in milliseconds representing the wall-clock
 * date & time in the provider's timezone, so we can compare against min_notice_hours
 * and max_advance_days accurately without timezone drift.
 */
function providerNowEpochMs(timezone?: string): number {
  const now = new Date();
  if (!timezone) return now.getTime();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? "0");
    const hour = get("hour") === 24 ? 0 : get("hour");
    return Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      hour,
      get("minute"),
      get("second"),
    );
  } catch {
    return now.getTime();
  }
}

function slotEpochMs(dateStr: string, minutesFromMidnight: number): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  const hours = Math.floor(minutesFromMidnight / 60);
  const mins = minutesFromMidnight % 60;
  return Date.UTC(year, month - 1, day, hours, mins, 0);
}

export interface DayScheduleInfo {
  isOpen: boolean;
  exception: PublicException | null;
  windows: { start_time: string; end_time: string }[];
  slots: string[];
  reason?: string;
}

export function getDaySchedule(
  availability: PublicAvailability | null,
  dateStr: string,
  durationMinutes: number,
  stepMinutes = 30,
  options?: {
    rules?: PublicBookingRules;
    timezone?: string;
  },
): DayScheduleInfo {
  if (!availability || !dateStr) {
    return { isOpen: false, exception: null, windows: [], slots: [] };
  }

  const exception =
    availability.exceptions.find((item) => item.date === dateStr) ?? null;

  let windows: { start_time: string; end_time: string }[] = [];

  if (exception) {
    if (exception.is_closed || !exception.start_time || !exception.end_time) {
      return {
        isOpen: false,
        exception,
        windows: [],
        slots: [],
        reason: exception.note || "Provider is closed on this date.",
      };
    }
    windows = [
      { start_time: exception.start_time, end_time: exception.end_time },
    ];
  } else {
    const weekday = pythonWeekday(dateStr);
    windows = availability.weekly
      .filter((item) => item.weekday === weekday)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }

  if (windows.length === 0) {
    return {
      isOpen: false,
      exception,
      windows: [],
      slots: [],
      reason: "Provider does not have working hours on this weekday.",
    };
  }

  const safeDuration = Math.max(5, durationMinutes || 60);
  const rules = options?.rules;
  const nowMs = providerNowEpochMs(options?.timezone);
  const minStartMs = nowMs + (rules?.min_notice_hours ?? 0) * 3600_000;
  const maxStartMs =
    rules?.max_advance_days != null
      ? nowMs + rules.max_advance_days * 86400_000
      : Number.POSITIVE_INFINITY;

  const busyOnDate = (availability.busy ?? [])
    .filter((item) => item.date === dateStr)
    .map((item) => {
      const start = parseTimeToMinutes(item.start_time);
      return { start, end: start + item.duration_minutes };
    });

  const candidateSlots: string[] = [];
  const validSlots: string[] = [];
  let blockedByNotice = false;
  let blockedByBusy = false;

  for (const win of windows) {
    const startMin = parseTimeToMinutes(win.start_time);
    const endMin = parseTimeToMinutes(win.end_time);
    for (
      let current = startMin;
      current + safeDuration <= endMin;
      current += stepMinutes
    ) {
      const slotTime = minutesToTime(current);
      candidateSlots.push(slotTime);

      const currentEpoch = slotEpochMs(dateStr, current);
      if (currentEpoch < minStartMs || currentEpoch > maxStartMs) {
        blockedByNotice = true;
        continue;
      }

      const slotEnd = current + safeDuration;
      const overlaps = busyOnDate.some(
        (busy) => current < busy.end && slotEnd > busy.start,
      );
      if (overlaps) {
        blockedByBusy = true;
        continue;
      }

      validSlots.push(slotTime);
    }
  }

  let reason: string | undefined;
  if (validSlots.length === 0 && candidateSlots.length > 0) {
    if (blockedByNotice && !blockedByBusy) {
      reason = `All slots on this date are past or within the ${rules?.min_notice_hours ?? 2}-hour minimum notice period.`;
    } else if (blockedByBusy && !blockedByNotice) {
      reason = "All slots on this date are already reserved.";
    } else {
      reason =
        "No available slots remain on this date for the selected duration.";
    }
  }

  return {
    isOpen: validSlots.length > 0,
    exception,
    windows,
    slots: validSlots,
    reason,
  };
}

export function startTimeError(
  availability: PublicAvailability | null,
  dateStr: string,
  time: string,
  durationMinutes: number,
  options?: { rules?: PublicBookingRules; timezone?: string },
): string {
  if (!availability || !dateStr || !time) return "";
  const { windows } = getDaySchedule(
    availability,
    dateStr,
    durationMinutes,
    30,
    options,
  );
  if (windows.length === 0) return "";

  const start = parseTimeToMinutes(time);
  const end = start + durationMinutes;
  const open = windows.filter(
    (item) =>
      start >= parseTimeToMinutes(item.start_time) &&
      start < parseTimeToMinutes(item.end_time),
  );
  if (open.length === 0) {
    const hours = windows
      .map(
        (item) =>
          `${item.start_time.slice(0, 5)} to ${item.end_time.slice(0, 5)}`,
      )
      .join(" and ");
    return `Choose a time within opening hours: ${hours}.`;
  }

  const closing = Math.max(
    ...open.map((item) => parseTimeToMinutes(item.end_time)),
  );
  if (end > closing) {
    return `${formatDuration(durationMinutes)} from ${time.slice(0, 5)} would run past closing time at ${minutesToTime(closing)}.`;
  }

  const now = providerNowEpochMs(options?.timezone);
  const startMs = slotEpochMs(dateStr, start);
  const notice = options?.rules?.min_notice_hours ?? 0;
  const furthest = options?.rules?.max_advance_days;
  if (startMs < now) return "That time has already passed.";
  if (startMs < now + notice * 3600_000) {
    return `Book at least ${notice} ${notice === 1 ? "hour" : "hours"} ahead.`;
  }
  if (furthest != null && startMs > now + furthest * 86400_000) {
    return `Bookings open only ${furthest} ${furthest === 1 ? "day" : "days"} ahead.`;
  }

  const taken = (availability.busy ?? []).some((item) => {
    const busyStart = parseTimeToMinutes(item.start_time);
    return (
      item.date === dateStr &&
      start < busyStart + item.duration_minutes &&
      end > busyStart
    );
  });
  return taken ? "That time clashes with another booking." : "";
}

export function weeklyDates(
  availability: PublicAvailability | null,
  firstDate: string,
  time: string,
  durationMinutes: number,
  count: number,
  options?: { rules?: PublicBookingRules; timezone?: string },
): string[] {
  const dates = [firstDate];
  if (!availability || !firstDate || !time) return dates;
  const [y, m, d] = firstDate.split("-").map(Number);
  const now = new Date();
  const last = toIsoDate(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 59),
  );
  for (let week = 1; dates.length < count; week++) {
    const date = toIsoDate(new Date(y, m - 1, d + week * 7));
    if (date > last) break;
    const open = getDaySchedule(availability, date, durationMinutes, 1, options);
    if (open.slots.includes(time.slice(0, 5))) dates.push(date);
  }
  return dates;
}

export function findFirstOpenDate(
  availability: PublicAvailability | null,
  fromDateStr: string,
  durationMinutes: number,
  options?: {
    rules?: PublicBookingRules;
    timezone?: string;
    days?: number;
  },
): string | null {
  if (!availability || !fromDateStr) return null;
  const [y, m, d] = fromDateStr.split("-").map(Number);
  const maxDays = options?.days ?? 60;
  for (let offset = 0; offset < maxDays; offset++) {
    const candidate = toIsoDate(new Date(y, m - 1, d + offset));
    const schedule = getDaySchedule(
      availability,
      candidate,
      durationMinutes,
      30,
      options,
    );
    if (schedule.isOpen) return candidate;
  }
  return null;
}
