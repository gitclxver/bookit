"use client";

import { useState } from "react";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Phone,
  Smartphone,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  isWalletMethod,
  money,
  paymentMethodLabel,
  titleCase,
} from "@/lib/format";
import CopyButton from "@/components/ui/copy-button";
import type { Payment, PaymentMethodPublic } from "@/types/api";

interface PaymentSubmitCardProps {
  bookingReference: string;
  currency: string;
  defaultAmount: number;
  depositRequired: number;
  methods: PaymentMethodPublic[];
  onSubmitted?: (payment: Payment) => void;
}

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-500";

export default function PaymentSubmitCard({
  bookingReference,
  currency,
  defaultAmount,
  depositRequired,
  methods,
  onSubmitted,
}: PaymentSubmitCardProps) {
  const [methodId, setMethodId] = useState<string>(
    methods[0] ? String(methods[0].id) : "",
  );
  const [amount, setAmount] = useState<string>(
    defaultAmount > 0 ? defaultAmount.toFixed(2) : "",
  );
  const [paymentRef, setPaymentRef] = useState(bookingReference);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<Payment | null>(null);

  const selectedMethod =
    methods.find((item) => String(item.id) === methodId) ?? methods[0] ?? null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedMethod) {
      setError("Select a payment method.");
      return;
    }
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const payment = await api.submitPayment(bookingReference, {
        payment_method_id: selectedMethod.id,
        amount: numericAmount,
        reference: paymentRef.trim() || null,
        proof_url: null,
      });
      setSubmitted(payment);
      onSubmitted?.(payment);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not record payment confirmation.",
      );
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-emerald-900">
              Payment submitted for verification
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Amount: {money(submitted.amount, submitted.currency)} · Status:{" "}
              {titleCase(submitted.status)}
            </p>
            {submitted.reference && (
              <p className="mt-1 text-xs text-emerald-700">
                Payment reference: {submitted.reference}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (methods.length === 0) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-sm text-amber-900">
        This provider has not published any active payment methods yet. Please
        contact the provider directly with reference{" "}
        <strong>{bookingReference}</strong>.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
      <div className="flex items-center gap-2">
        <CreditCard size={18} className="text-blue-600" />
        <h3 className="text-base font-semibold text-slate-900">
          Payment details &amp; confirmation
        </h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Send{" "}
        {depositRequired > 0
          ? `at least ${money(depositRequired, currency)} deposit`
          : "your payment"}{" "}
        using one of the options below (following any POP instructions listed),
        then confirm payment sent.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {methods.map((method) => {
          const active = selectedMethod?.id === method.id;
          const wallet = isWalletMethod(method.method_type);
          return (
            <div
              key={method.id}
              role="button"
              tabIndex={0}
              onClick={() => setMethodId(String(method.id))}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setMethodId(String(method.id));
                }
              }}
              className={`cursor-pointer rounded-xl border p-4 text-left transition ${
                active
                  ? "border-blue-600 bg-white ring-2 ring-blue-600/10"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    wallet
                      ? "bg-violet-50 text-violet-600"
                      : "bg-blue-50 text-blue-600"
                  }`}
                >
                  {wallet ? <Smartphone size={16} /> : <Building2 size={16} />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {method.display_name}
                  </p>
                  <p className="text-xs font-medium text-blue-600">
                    {paymentMethodLabel(method.method_type)}
                    {method.bank_name ? ` · ${method.bank_name}` : ""}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                {method.account_holder && (
                  <p>
                    {wallet ? "Recipient" : "Holder"}: {method.account_holder}
                  </p>
                )}
                {method.phone_number && (
                  <div
                    className="flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Phone size={12} className="text-violet-600" />
                      {method.phone_number}
                    </span>
                    <CopyButton value={method.phone_number} />
                  </div>
                )}
                {method.account_number && (
                  <div
                    className="flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>
                      Account: <strong>{method.account_number}</strong>
                      {method.branch_code
                        ? ` · Branch ${method.branch_code}`
                        : ""}
                    </span>
                    <CopyButton value={method.account_number} />
                  </div>
                )}
                {method.instructions && (
                  <p className="pt-1 text-slate-500">{method.instructions}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            Amount ({currency})
          </label>
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            Transfer / payment reference (optional)
          </label>
          <input
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
            placeholder={bookingReference}
            className={fieldClass}
          />
        </div>
        {error && (
          <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700 sm:col-span-2">
            {error}
          </p>
        )}
        <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-[11px] leading-5 text-blue-900 sm:col-span-2">
          <strong>Disclaimer:</strong> No files are uploaded and no funds are
          charged automatically. Follow the provider&apos;s instructions above
          if they ask for proof of payment separately, and click below to record
          your payment, update your status to{" "}
          <strong>Awaiting Verification</strong>, and notify the provider.
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 sm:w-auto"
          >
            {pending ? "Confirming..." : "Confirm payment sent"}
          </button>
        </div>
      </form>
    </div>
  );
}
