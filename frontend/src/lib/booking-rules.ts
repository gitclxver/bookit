import type {
  Discount,
  BookingRuleOverride,
  PublicBookingRules,
  Service,
} from "@/types/api";

export type EffectiveRule = {
  deposit_type: "PERCENT" | "FIXED";
  deposit_percent: number;
  deposit_amount: string | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
};

const SAFE_FALLBACK: EffectiveRule = {
  deposit_type: "PERCENT",
  deposit_percent: 0,
  deposit_amount: null,
  min_notice_hours: 2,
  max_advance_days: 60,
  payment_window_minutes: 30,
  cancellation_notice_hours: 24,
};

export function effectiveRuleFor(
  service: Service | null | undefined,
  providerDefault: PublicBookingRules | null | undefined,
): EffectiveRule {
  const override = (service?.rule_override ??
    null) as BookingRuleOverride | null;
  const src = override ?? providerDefault ?? null;

  if (!src) return SAFE_FALLBACK;

  return {
    deposit_type: (src.deposit_type ?? "PERCENT") as "PERCENT" | "FIXED",
    deposit_percent: src.deposit_percent ?? 0,
    deposit_amount: src.deposit_amount ?? null,
    min_notice_hours: src.min_notice_hours ?? 2,
    max_advance_days: src.max_advance_days ?? 60,
    payment_window_minutes: src.payment_window_minutes ?? 30,
    cancellation_notice_hours: src.cancellation_notice_hours ?? 24,
  };
}

export function discountRule(discount: Discount) {
  return `${discount.min_quantity} or more ${discount.kind === "GROUP" ? "people" : "sessions"}`;
}

export function maxQuantity(
  service: Service | null | undefined,
  kind: Discount["kind"],
) {
  return (service?.discounts ?? [])
    .filter((item) => item.kind === kind)
    .reduce((most, item) => Math.max(most, item.max_quantity), 1);
}

export function bestDiscount(
  service: Service | null | undefined,
  people: number,
  sessions: number,
): Discount | null {
  return (service?.discounts ?? [])
    .filter(
      (item) =>
        (item.kind === "GROUP" ? people : sessions) >= item.min_quantity,
    )
    .reduce<Discount | null>(
      (best, item) => (best && best.percent >= item.percent ? best : item),
      null,
    );
}

export function applyDiscount(price: number, percent: number) {
  const off = Math.round(price * percent) / 100;
  return { off, total: price - off };
}

export function computeDeposit(price: number, rule: EffectiveRule): number {
  if (rule.deposit_type === "FIXED") {
    const amount = Number(rule.deposit_amount ?? 0);
    return Math.min(Math.max(amount, 0), price);
  }
  const pct = Math.min(Math.max(rule.deposit_percent, 0), 100);
  return Math.round(((price * pct) / 100) * 100) / 100;
}

export function depositLabel(
  rule: EffectiveRule,
  formatMoney: (n: number) => string,
): string {
  if (rule.deposit_type === "FIXED") {
    const amount = Number(rule.deposit_amount ?? 0);
    return amount > 0 ? `${formatMoney(amount)} fixed deposit` : "No deposit";
  }
  return rule.deposit_percent > 0 ? `${rule.deposit_percent}%` : "No deposit";
}
