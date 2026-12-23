import type { BookingExtras } from "@/types/api";
const CURRENCY_SYMBOLS: Record<string, string> = {
  NAD: "N$",
  ZAR: "R",
  USD: "$"
};

function formatNumber(value: number) {
  return value.toLocaleString("en-NA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function money(amount: string | number, currency?: string | null) {
  const raw = typeof amount === "number" ? amount : Number(amount);
  const code = (currency || "NAD").trim().toUpperCase();

  const value = Number.isFinite(raw) ? raw : 0;

  const symbol = CURRENCY_SYMBOLS[code];
  if (symbol) {
    return `${symbol}${formatNumber(value)}`;
  }

  try {
    return new Intl.NumberFormat("en-NA", {
      style: "currency",
      currency: code,
      currencyDisplay: "symbol",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${code} ${formatNumber(value)}`;
  }
}

export function titleCase(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function clock(value: string) {
  return value.slice(0, 5);
}

export function endTime(start: string, durationMinutes: number) {
  const [hours, minutes] = clock(start).split(":").map(Number);
  const total = hours * 60 + minutes + durationMinutes;
  const endHours = Math.floor(total / 60) % 24;
  const endMinutes = total % 60;
  return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return (
    [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(" ") ||
    "0 min"
  );
}

export function formatDay(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("en-NA", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function todayInputValue(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function bookingStatusClass(status: string) {
  switch (status) {
    case "CONFIRMED":
      return "bg-green-50 text-green-700";
    case "PENDING_PAYMENT":
    case "PENDING_CONFIRMATION":
      return "bg-amber-50 text-amber-700";
    case "COMPLETED":
      return "bg-blue-50 text-blue-700";
    case "CANCELLED":
    case "REJECTED":
      return "bg-red-50 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export function paymentMethodLabel(type: string) {
  switch (type) {
    case "EFT":
    case "DIRECT_DEPOSIT":
      return "Bank Transfer";
    case "EWALLET":
    case "EASYWALLET":
    case "MOBILE_WALLET":
      return "Mobile Wallet";
    case "CASH":
      return "Cash";
    default:
      return titleCase(type);
  }
}

export function isWalletMethod(type: string) {
  return (
    type === "EWALLET" || type === "EASYWALLET" || type === "MOBILE_WALLET"
  );
}

export function paymentStatusClass(status: string) {
  switch (status) {
    case "PAID":
    case "VERIFIED":
    case "DEPOSIT_PAID":
      return "bg-green-50 text-green-700";
    case "AWAITING_VERIFICATION":
    case "PARTIALLY_PAID":
    case "UNPAID":
      return "bg-amber-50 text-amber-700";
    case "REJECTED":
    case "REFUNDED":
      return "bg-red-50 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export function bookingExtras(booking: BookingExtras) {
  const parts = [];
  if ((booking.session_count ?? 1) > 1)
    parts.push(`Session ${booking.session_number} of ${booking.session_count}`);
  if ((booking.people ?? 1) > 1) parts.push(`${booking.people} people`);
  return parts.join(", ");
}
