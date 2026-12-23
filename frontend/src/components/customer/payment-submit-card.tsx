"use client";

import { useState } from "react";
import { Banknote, Check, CheckCircle2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { isWalletMethod, money, paymentMethodLabel } from "@/lib/format";
import CopyButton from "@/components/ui/copy-button";
import MethodLogo, { bankFor, groupMethods } from "@/components/ui/bank-logo";
import {
  FIELD,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from "@/components/customer/booking-ui";
import type { PaymentMethodPublic } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";
import NumberInput from "@/components/ui/number-input";

interface PayableBooking {
  reference: string;
  currency: string;
  total_price: string;
  deposit_required: string;
  status: string;
  payment_status: string;
  pay_in_cash?: boolean;
  series_reference?: string | null;
}

export function canPay(
  booking: PayableBooking,
  methods?: PaymentMethodPublic[],
) {
  if (booking.series_reference || booking.payment_status === "PAID")
    return false;
  if (booking.status === "PENDING_CONFIRMATION")
    return (
      Boolean(booking.pay_in_cash) ||
      (booking.payment_status === "UNPAID" &&
        (!methods || methods.some((item) => item.method_type === "CASH")))
    );
  return booking.status === "PENDING_PAYMENT" || booking.status === "CONFIRMED";
}

export function MethodDetails({ method }: { method: PaymentMethodPublic }) {
  const wallet = isWalletMethod(method.method_type);
  const rows = [
    { label: wallet ? "Recipient" : "Account holder", value: method.account_holder },
    { label: "Phone", value: method.phone_number, copy: true },
    { label: "Account number", value: method.account_number, copy: true },
    { label: "Branch code", value: method.branch_code, copy: true },
  ].filter((row) => row.value);

  return (
    <div className="space-y-3 text-sm">
      {rows.length > 0 && (
        <dl className="divide-y divide-slate-100">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex min-h-12 items-center justify-between gap-3 py-2"
            >
              <dt className="text-slate-500">{row.label}</dt>
              <dd className="flex min-w-0 items-center gap-2 text-right font-semibold text-slate-900">
                <span className="break-all">{row.value}</span>
                {row.copy && <CopyButton value={row.value ?? ""} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {method.instructions && (
        <p className="leading-6 text-slate-500">{method.instructions}</p>
      )}
    </div>
  );
}

function MethodName({ method }: { method: PaymentMethodPublic }) {
  const cash = method.method_type === "CASH";
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold text-slate-900">
        {cash ? "Cash" : method.display_name}
      </span>
      <span className="block truncate text-xs text-slate-500">
        {cash
          ? "Pay at your appointment"
          : [
              paymentMethodLabel(method.method_type),
              bankFor(method)?.name ?? method.bank_name,
            ]
              .filter(Boolean)
              .join(" · ")}
      </span>
    </span>
  );
}

export function MethodList({ methods }: { methods: PaymentMethodPublic[] }) {
  return (
    <div className="space-y-5">
      {groupMethods(methods).map((group) => (
        <section key={group.label}>
          <h3 className="mb-2 text-xs font-semibold text-slate-500">
            {group.label}
          </h3>
          <ul className="grid gap-3 md:grid-cols-2">
            {group.methods.map((method) => (
              <li
                key={method.id}
                className="rounded-3xl border border-slate-200 bg-surface p-4 sm:p-5"
              >
                <div className="mb-3 flex items-center gap-3">
                  <MethodLogo method={method} />
                  <MethodName method={method} />
                </div>
                <MethodDetails method={method} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function balance(booking: PayableBooking) {
  const total = Number(booking.total_price);
  return booking.payment_status === "DEPOSIT_PAID"
    ? total - Number(booking.deposit_required)
    : total;
}

function startingAmount(booking: PayableBooking) {
  const deposit = Number(booking.deposit_required);
  return deposit > 0 && booking.payment_status !== "DEPOSIT_PAID"
    ? deposit
    : balance(booking);
}

export default function PaymentSubmitCard({
  booking,
  methods,
  onChange,
}: {
  booking: PayableBooking;
  methods: PaymentMethodPublic[];
  onChange?: () => void;
}) {
  const [methodId, setMethodId] = useState<number | null>(null);
  const [amount, setAmount] = useState(() =>
    startingAmount(booking).toFixed(2),
  );
  const [paymentRef, setPaymentRef] = useState(booking.reference);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"cash" | "sent" | null>(null);
  const [switching, setSwitching] = useState(false);

  const payingCash = booking.pay_in_cash || done === "cash";
  const deposit = Number(booking.deposit_required);
  const cashOnly = booking.status === "PENDING_CONFIRMATION" && !payingCash;
  const groups = groupMethods(
    methods.filter((item) =>
      payingCash
        ? item.method_type !== "CASH"
        : !cashOnly || item.method_type === "CASH",
    ),
  );
  const shown = groups.flatMap((group) => group.methods);
  const selected = shown.find((item) => item.id === methodId) ?? shown[0];

  async function run(action: () => Promise<unknown>, result: "cash" | "sent") {
    setPending(true);
    setError("");
    try {
      await action();
      setDone(result);
      setSwitching(false);
      onChange?.();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  if (done === "sent") {
    return (
      <p
        role="status"
        className="flex items-start gap-3 rounded-3xl bg-emerald-50 p-5 text-sm leading-6 text-emerald-800"
      >
        <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
        Thanks. The provider will check that your payment arrived.
      </p>
    );
  }

  if (payingCash && !switching) {
    return (
      <div className="rounded-3xl bg-blush-50 p-5 ring-1 ring-blush-200/40">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-blue-600">
            <Banknote size={20} />
          </span>
          <div>
            <p className="font-bold text-slate-900">
              You&apos;re paying cash at your appointment
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Bring {money(balance(booking), booking.currency)} with
              you. The provider marks it as paid when they receive it.
            </p>
          </div>
        </div>
        {shown.length > 0 && (
          <button
            type="button"
            onClick={() => setSwitching(true)}
            className={`mt-4 w-full sm:w-auto ${SECONDARY_BUTTON}`}
          >
            Pay another way
          </button>
        )}
      </div>
    );
  }

  if (!selected) {
    return (
      <p className="rounded-3xl bg-amber-50 p-5 text-sm leading-6 text-amber-900">
        This provider hasn&apos;t added a way to pay yet. Contact them and
        mention <strong>{booking.reference}</strong>.
      </p>
    );
  }

  const cashSelected = selected.method_type === "CASH";

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="How to pay" className="space-y-2.5">
        {groups.map((group) => (
          <div key={group.label} className="space-y-2.5">
            <p className="pt-1 text-xs font-semibold text-slate-500">
              {group.label}
            </p>
            {group.methods.map((method) => {
              const active = selected.id === method.id;
              return (
                <div
                  key={method.id}
                  className={`rounded-3xl border transition ${active ? "border-blue-600 bg-surface ring-4 ring-blue-600/10" : "border-slate-200 bg-surface hover:border-blue-300"}`}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setMethodId(method.id);
                      setError("");
                    }}
                    className="flex w-full items-center gap-3.5 rounded-3xl p-4 text-left"
                  >
                    <MethodLogo method={method} />
                    <MethodName method={method} />
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${active ? "border-blue-600 bg-blue-600 text-white" : "border-blue-300"}`}
                    >
                      {active && <Check size={14} strokeWidth={3} />}
                    </span>
                  </button>
                  {active && !cashSelected && (
                    <div className="border-t border-slate-100 px-4 py-3">
                      <MethodDetails method={method} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {cashSelected ? (
        <div>
          {selected.instructions && (
            <p className="mb-3 text-sm leading-6 text-slate-500">
              {selected.instructions}
            </p>
          )}
          <p className="text-sm leading-6 text-slate-500">
            {deposit > 0 && booking.status === "PENDING_PAYMENT"
              ? "You won't need to send the deposit first. Your time is held while the provider decides whether to accept."
              : "Bring the money with you and pay the provider in person."}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => api.chooseCash(booking.reference), "cash")}
            className={`mt-4 w-full ${PRIMARY_BUTTON}`}
          >
            {pending ? "Saving..." : "Pay cash at my appointment"}
          </button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                api.submitPayment(booking.reference, {
                  payment_method_id: selected.id,
                  amount: Number(amount),
                  reference: paymentRef.trim() || null,
                }),
              "sent",
            );
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <label className="text-sm font-medium text-slate-700">
            Amount you sent ({booking.currency})
            <NumberInput
              required
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Reference you used
            <TextInput
              kind="text"
              value={paymentRef}
              maxLength={120}
              onChange={(event) => setPaymentRef(event.target.value)}
              className={`mt-1.5 ${FIELD}`}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={pending}
              className={`w-full ${PRIMARY_BUTTON}`}
            >
              {pending ? "Saving..." : "I've sent the payment"}
            </button>
            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
              Send the money with your own bank first. BookIT never charges you,
              it only tells the provider to look out for it.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
