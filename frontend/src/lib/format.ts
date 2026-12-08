export function money(amount: string | number, currency = "NAD") {
  const value = typeof amount === "number" ? amount : Number(amount);

  if (Number.isNaN(value)) {
    return `${currency} 0.00`;
  }

  try {
    return new Intl.NumberFormat("en-NA", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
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

export function todayInputValue() {
  const date = new Date();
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
      return "EFT Bank Transfer";
    case "DIRECT_DEPOSIT":
      return "Direct Deposit";
    case "EWALLET":
      return "eWallet";
    case "EASYWALLET":
      return "EasyWallet";
    case "MOBILE_WALLET":
      return "Mobile Wallet";
    default:
      return titleCase(type);
  }
}

export function isWalletMethod(type: string) {
  return type === "EWALLET" || type === "EASYWALLET" || type === "MOBILE_WALLET";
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
