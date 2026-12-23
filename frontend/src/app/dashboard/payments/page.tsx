"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  Check,
  CreditCard,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  isWalletMethod,
  formatWhen,
  money,
  paymentMethodLabel,
  paymentStatusClass,
  titleCase,
} from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import BrandLoader from "@/components/ui/brand-loader";
import ConfirmDialog, { type ConfirmTone } from "@/components/ui/confirm-dialog";
import CopyButton from "@/components/ui/copy-button";
import Modal from "@/components/ui/modal";
import MethodLogo, {
  BankImage,
  BANKS,
  findBank,
  findWallet,
  WALLETS,
} from "@/components/ui/bank-logo";
import type {
  Booking,
  Payment,
  PaymentMethod,
  PaymentMethodType,
} from "@/types/api";
import { TextArea, TextInput } from "@/components/ui/text-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

const AUTO_NAMES = [...BANKS, ...WALLETS].map((item) => item.name);

const PAYMENT_STATUS_TABS = [
  "ALL",
  "AWAITING_VERIFICATION",
  "VERIFIED",
  "REJECTED",
  "REFUNDED",
];

const emptyMethod = {
  method_type: "EFT" as PaymentMethodType,
  display_name: "",
  bank_name: "",
  account_holder: "",
  account_number: "",
  phone_number: "",
  branch_code: "",
  instructions: "",
};

type ConfirmState = {
  title: string;
  description: string;
  confirmLabel: string;
  tone: ConfirmTone;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputDefaultValue?: string;
  onConfirm: (note: string) => Promise<void>;
} | null;

export default function PaymentsPage() {
  const { token, provider } = useAuth();
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMethodId, setEditingMethodId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyMethod);

  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [pending, setPending] = useState(false);
  const [cashPending, setCashPending] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [refundById, setRefundById] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    if (!token) return;
    const [nextMethods, nextPayments, nextBookings] = await Promise.all([
      api.paymentMethods(token),
      api.payments(token),
      api.bookings(token),
    ]);
    setMethods(nextMethods);
    setPayments(nextPayments);
    setBookings(nextBookings);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([
      api.paymentMethods(token),
      api.payments(token),
      api.bookings(token),
    ])
      .then(([nextMethods, nextPayments, nextBookings]) => {
        if (!active) return;
        setMethods(nextMethods);
        setPayments(nextPayments);
        setBookings(nextBookings);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load payments.",
        );
        setMethods([]);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const filteredPayments = useMemo(() => {
    if (statusFilter === "ALL") return payments;
    return payments.filter((p) => p.status === statusFilter);
  }, [payments, statusFilter]);

  const stats = useMemo(() => {
    const activeMethods = (methods ?? []).filter((m) => m.is_active).length;
    const awaiting = payments.filter(
      (p) => p.status === "AWAITING_VERIFICATION",
    );
    const verifiedTotal = payments
      .filter((p) => p.status === "VERIFIED" || p.status === "REFUNDED")
      .reduce(
        (sum, p) => sum + Number(p.amount) - Number(p.refunded_amount || 0),
        0,
      );
    const refundedTotal = payments.reduce(
      (sum, p) => sum + Number(p.refunded_amount || 0),
      0,
    );
    return {
      activeMethods,
      awaitingCount: awaiting.length,
      verifiedTotal,
      refundedTotal,
    };
  }, [methods, payments]);

  function openCreateMethod() {
    setEditingMethodId(null);
    setForm(emptyMethod);
    setModalError("");
    setModalOpen(true);
  }

  function startEditMethod(method: PaymentMethod) {
    setEditingMethodId(method.id);
    setForm({
      method_type: method.method_type,
      display_name: method.display_name,
      bank_name: method.bank_name ?? "",
      account_holder: method.account_holder ?? "",
      account_number: method.account_number ?? "",
      phone_number: method.phone_number ?? "",
      branch_code: method.branch_code ?? "",
      instructions: method.instructions ?? "",
    });
    setModalError("");
    setModalOpen(true);
  }

  const selectedBank = findBank(form.bank_name);
  const walletSelected = isWalletMethod(form.method_type);
  const selectedWallet = findWallet(form);
  const cashMethod = methods?.find((item) => item.method_type === "CASH");
  const acceptsCash = cashMethod?.is_active ?? false;

  async function toggleCash() {
    if (!token) return;
    setCashPending(true);
    setError("");
    try {
      if (cashMethod)
        await api.setPaymentMethodActive(token, cashMethod.id, !acceptsCash);
      else
        await api.createPaymentMethod(token, {
          method_type: "CASH",
          display_name: "Cash",
        });
      await load();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not change your cash setting.",
      );
    } finally {
      setCashPending(false);
    }
  }

  function pick(method_type: PaymentMethodType, name: string, bank: string) {
    setForm((curr) => ({
      ...curr,
      method_type,
      bank_name: bank,
      display_name:
        !curr.display_name || AUTO_NAMES.includes(curr.display_name)
          ? name
          : curr.display_name,
    }));
  }

  function chooseWallet(wallet: (typeof WALLETS)[number]) {
    pick(wallet.type, wallet.name, wallet.bank);
  }

  function chooseChannel(wallet: boolean) {
    if (wallet === isWalletMethod(form.method_type)) return;
    if (wallet)
      chooseWallet(
        WALLETS.find((item) => item.bank === selectedBank?.name) ?? WALLETS[0],
      );
    else pick("EFT", form.bank_name, form.bank_name);
  }

  async function saveMethod(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setPending(true);
    setModalError("");
    const payload = {
      method_type: form.method_type,
      display_name: form.display_name.trim(),
      bank_name: form.bank_name.trim() || null,
      account_holder: form.account_holder.trim() || null,
      account_number: walletSelected ? null : form.account_number.trim() || null,
      phone_number: form.phone_number.trim() || null,
      branch_code: walletSelected ? null : form.branch_code.trim() || null,
      instructions: form.instructions.trim() || null,
    };
    try {
      if (editingMethodId !== null) {
        await api.updatePaymentMethod(token, editingMethodId, payload);
      } else {
        await api.createPaymentMethod(token, payload);
      }
      setModalOpen(false);
      setForm(emptyMethod);
      setEditingMethodId(null);
      await load();
    } catch (caught) {
      setModalError(
        caught instanceof ApiError
          ? caught.message
          : editingMethodId !== null
            ? "Could not update the payment method."
            : "Could not add the payment method.",
      );
    } finally {
      setPending(false);
    }
  }

  function promptToggleMethod(method: PaymentMethod) {
    if (!token) return;
    const nextActive = !method.is_active;
    setConfirmState({
      title: nextActive
        ? `Activate "${method.display_name}"?`
        : `Deactivate "${method.display_name}"?`,
      description: nextActive
        ? "Customers will be able to see and pay with this method on your booking page."
        : "Customers will no longer see this method for new payments. Existing payment records are preserved.",
      confirmLabel: nextActive ? "Activate method" : "Deactivate method",
      tone: nextActive ? "success" : "warning",
      onConfirm: async () => {
        await api.setPaymentMethodActive(token, method.id, nextActive);
        await load();
      },
    });
  }

  function promptDeleteMethod(method: PaymentMethod) {
    if (!token) return;
    setConfirmState({
      title: `Remove "${method.display_name}"?`,
      description:
        "This deactivates and hides the payment method from new bookings while preserving historical payment links.",
      confirmLabel: "Remove method",
      tone: "danger",
      onConfirm: async () => {
        await api.deletePaymentMethod(token, method.id);
        if (editingMethodId === method.id) {
          setEditingMethodId(null);
          setModalOpen(false);
        }
        await load();
      },
    });
  }

  function promptDecision(payment: Payment, approved: boolean) {
    if (!token) return;
    setConfirmState({
      title: approved
        ? `Verify payment #${payment.id}?`
        : `Reject payment #${payment.id}?`,
      description: approved
        ? `Confirming ${money(payment.amount, payment.currency)} will update the booking payment status and confirm the booking if the deposit requirement is met.`
        : `Rejecting ${money(payment.amount, payment.currency)} marks this submission as rejected so the customer can submit valid proof.`,
      confirmLabel: approved ? "Verify payment" : "Reject payment",
      tone: approved ? "success" : "danger",
      inputLabel: "Provider note (optional)",
      inputPlaceholder: approved
        ? "e.g. Cleared in FNB statement"
        : "e.g. Reference not found on statement",
      onConfirm: async (note) => {
        await api.verifyPayment(token, payment.id, approved, note.trim());
        await load();
      },
    });
  }

  function promptRefund(payment: Payment) {
    if (!token) return;
    const amount = Number(refundById[payment.id] ?? "");
    const remaining =
      Number(payment.amount) - Number(payment.refunded_amount || 0);
    if (!amount || amount <= 0 || amount > remaining) {
      setError(
        `Enter a valid refund amount up to ${money(remaining, payment.currency)}.`,
      );
      return;
    }
    setError("");
    setConfirmState({
      title: `Record refund of ${money(amount, payment.currency)}?`,
      description:
        "Refunds are recorded in BookIt for bookkeeping and booking status updates; funds are not transferred automatically.",
      confirmLabel: "Record refund",
      tone: "warning",
      inputLabel: "Refund note (optional)",
      inputPlaceholder: "e.g. Returned via eWallet / EFT",
      onConfirm: async (note) => {
        await api.refundPayment(token, payment.id, amount, note.trim());
        setRefundById((curr) => ({ ...curr, [payment.id]: "" }));
        await load();
      },
    });
  }

  async function handleConfirmAction(inputValue: string) {
    if (!confirmState) return;
    setConfirmPending(true);
    setError("");
    try {
      await confirmState.onConfirm(inputValue);
      setConfirmState(null);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Operation could not be completed.",
      );
      setConfirmState(null);
    } finally {
      setConfirmPending(false);
    }
  }

  if (!provider || methods === null) {
    return <BrandLoader inline />;
  }

  const listedMethods = methods.filter((item) => item.method_type !== "CASH");

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl lg:text-3xl">
            Payments &amp; Wallets
          </h1>
          <p className="mt-1 hidden text-sm text-slate-500 sm:block">
            Set up mobile wallets and bank transfers, and verify incoming payments for{" "}
            {provider.business_name}.
          </p>
        </div>

        <button
          type="button"
          data-tour="payment-method"
          onClick={openCreateMethod}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"
        >
          <Plus size={18} />
          Add payment method
        </button>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Active methods</p>
          <p className="mt-1 truncate text-lg font-bold sm:text-2xl text-slate-900">
            {stats.activeMethods}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Awaiting verification
          </p>
          <p className="mt-1 truncate text-lg font-bold sm:text-2xl text-amber-600">
            {stats.awaitingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Money received</p>
          <p className="mt-1 truncate text-lg font-bold sm:text-2xl text-emerald-700">
            {money(stats.verifiedTotal, provider.currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Recorded refunds</p>
          <p className="mt-1 truncate text-lg font-bold sm:text-2xl text-slate-900">
            {money(stats.refundedTotal, provider.currency)}
          </p>
        </div>
      </div>

      {/* Payment methods cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Payment methods
            </h2>
            <p className="text-xs text-slate-500">
              Shown to customers at checkout for deposits and balances.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm sm:p-5">
          <MethodLogo method={{ method_type: "CASH", display_name: "Cash" }} />
          <div className="min-w-0 flex-1">
            <h3 id="cash-label" className="font-semibold text-slate-900">
              Accept cash at the appointment
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">
              Customers can choose cash instead of sending a deposit. You then
              decide whether to confirm the booking.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={acceptsCash}
            aria-labelledby="cash-label"
            disabled={cashPending}
            onClick={() => void toggleCash()}
            className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition disabled:opacity-60 ${acceptsCash ? "bg-blue-600" : "bg-slate-300"}`}
          >
            <span
              className={`h-6 w-6 rounded-full bg-[#fff] shadow transition-transform ${acceptsCash ? "translate-x-6" : ""}`}
            />
          </button>
        </div>

        {listedMethods.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-surface p-10 text-center">
            <Wallet size={28} className="mx-auto text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              No payment methods yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Add a bank account or mobile wallet number so
              customers know where to pay.
            </p>
            <button
              type="button"
              onClick={openCreateMethod}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus size={15} />
              Add your first method
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4">
            {listedMethods.map((method) => {
              const wallet = isWalletMethod(method.method_type);
              return (
                <div
                  key={method.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-surface p-5 shadow-sm transition ${
                    method.is_active
                      ? "border-slate-200"
                      : "border-slate-200/70 bg-slate-50/70 opacity-80"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <MethodLogo method={method} />
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold text-slate-900">
                            {method.display_name}
                          </h3>
                          <p className="text-xs font-medium text-blue-600">
                            {paymentMethodLabel(method.method_type)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          method.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {method.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                      {method.bank_name && (
                        <p>
                          <span className="text-slate-400">
                            {wallet ? "Provider:" : "Bank:"}
                          </span>{" "}
                          <strong className="text-slate-800">
                            {method.bank_name}
                          </strong>
                        </p>
                      )}
                      {method.account_holder && (
                        <p>
                          <span className="text-slate-400">
                            {wallet ? "Recipient:" : "Holder:"}
                          </span>{" "}
                          <strong className="text-slate-800">
                            {method.account_holder}
                          </strong>
                        </p>
                      )}
                      {method.phone_number && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <p className="inline-flex items-center gap-1 font-medium text-slate-800">
                            <Phone size={12} className="text-blue-600" />
                            {method.phone_number}
                          </p>
                          <CopyButton value={method.phone_number} />
                        </div>
                      )}
                      {method.account_number && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <p>
                            <span className="text-slate-400">Account:</span>{" "}
                            <strong className="text-slate-800">
                              {method.account_number}
                            </strong>
                            {method.branch_code
                              ? ` · Branch ${method.branch_code}`
                              : ""}
                          </p>
                          <CopyButton value={method.account_number} />
                        </div>
                      )}
                      {!method.bank_name &&
                        !method.account_holder &&
                        !method.phone_number &&
                        !method.account_number && (
                          <p className="text-slate-400">
                            See instructions below
                          </p>
                        )}
                    </div>

                    {method.instructions && (
                      <p className="mt-3 text-xs leading-5 text-slate-500">
                        {method.instructions}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => startEditMethod(method)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 sm:py-2"
                    >
                      <Pencil size={13} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => promptToggleMethod(method)}
                      className={`rounded-lg px-3 py-2.5 text-xs font-semibold sm:py-2 ${
                        method.is_active
                          ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      {method.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => promptDeleteMethod(method)}
                      className="ml-auto inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 sm:py-2"
                    >
                      <Trash2 size={13} />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Submitted payments */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Payments
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Approve proof to confirm a booking once the deposit is covered.
            </p>
          </div>
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {PAYMENT_STATUS_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition max-sm:min-h-10 ${
                  statusFilter === tab
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab === "ALL" ? "All" : titleCase(tab)}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile card list */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredPayments.map((payment) => {
            const booking = bookings.find(
              (item) => item.id === payment.booking_id,
            );
            const remaining =
              Number(payment.amount) - Number(payment.refunded_amount || 0);
            return (
              <div key={payment.id} className="space-y-3 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {booking?.customer_name ?? `Payment #${payment.id}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {booking
                        ? `${booking.reference} · ${booking.service_name}`
                        : `Booking #${payment.booking_id}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {payment.payment_method_id === null ? "Recorded" : "Sent"}{" "}
                        {formatWhen(payment.submitted_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentStatusClass(payment.status)}`}
                  >
                    {titleCase(payment.status)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-slate-900">
                    {money(payment.amount, payment.currency)}
                  </span>
                  <span className="text-xs text-slate-500">
                    {payment.payment_method_id === null
                      ? "Cash"
                      : `Ref: ${payment.reference || "none"}`}
                  </span>
                </div>

                {payment.proof_url && (
                  <a
                    href={payment.proof_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs font-semibold text-blue-600 hover:underline"
                  >
                    View payment proof ↗
                  </a>
                )}

                {payment.status === "AWAITING_VERIFICATION" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => promptDecision(payment, true)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
                    >
                      <Check size={14} />
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => promptDecision(payment, false)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                    >
                      <Ban size={14} />
                      Reject
                    </button>
                  </div>
                )}

                {payment.status === "VERIFIED" && remaining > 0 && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={remaining}
                      value={refundById[payment.id] ?? ""}
                      onChange={(event) =>
                        setRefundById((current) => ({
                          ...current,
                          [payment.id]: event.target.value,
                        }))
                      }
                      placeholder={`Max ${remaining.toFixed(2)}`}
                      className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => promptRefund(payment)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <RotateCcw size={13} />
                      Record refund
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {filteredPayments.length === 0 && (
            <p className="px-5 py-12 text-center text-sm text-slate-500">
              No payments match this filter.
            </p>
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[880px] text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-4 font-medium">Payment</th>
                <th className="px-5 py-4 font-medium">Booking</th>
                <th className="px-5 py-4 font-medium">Amount</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPayments.map((payment) => {
                const booking = bookings.find(
                  (item) => item.id === payment.booking_id,
                );
                const remaining =
                  Number(payment.amount) - Number(payment.refunded_amount || 0);
                return (
                  <tr
                    key={payment.id}
                    className="border-b border-slate-100 align-top last:border-0"
                  >
                    <td className="px-5 py-4">
                      <p className="text-sm font-semibold text-slate-800">
                        {booking?.customer_name ?? `Payment #${payment.id}`}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {payment.payment_method_id === null ? "Recorded" : "Sent"}{" "}
                        {formatWhen(payment.submitted_at)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {payment.reference
                          ? `Reference: ${payment.reference}`
                          : payment.payment_method_id === null
                            ? "Cash"
                            : "No reference"}
                      </p>
                      {payment.proof_url && (
                        <a
                          href={payment.proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-medium text-blue-600 hover:underline"
                        >
                          View proof
                        </a>
                      )}
                      {payment.provider_note && (
                        <p className="mt-1 text-xs text-slate-400">
                          Note: {payment.provider_note}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-700">
                      {booking
                        ? booking.reference
                        : `Booking #${payment.booking_id}`}
                      {booking && (
                        <p className="mt-1 text-xs text-slate-400">
                          {booking.service_name}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-sm font-semibold text-slate-800">
                      {money(payment.amount, payment.currency)}
                      {Number(payment.refunded_amount) > 0 && (
                        <p className="mt-1 text-xs font-medium text-slate-400">
                          Refunded{" "}
                          {money(payment.refunded_amount, payment.currency)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentStatusClass(payment.status)}`}
                      >
                        {titleCase(payment.status)}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {payment.status === "AWAITING_VERIFICATION" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => promptDecision(payment, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <Check size={14} />
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => promptDecision(payment, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Ban size={14} />
                            Reject
                          </button>
                        </div>
                      )}
                      {payment.status === "VERIFIED" && remaining > 0 && (
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={remaining}
                            value={refundById[payment.id] ?? ""}
                            onChange={(event) =>
                              setRefundById((current) => ({
                                ...current,
                                [payment.id]: event.target.value,
                              }))
                            }
                            placeholder={`Max ${remaining.toFixed(2)}`}
                            className="w-28 rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => promptRefund(payment)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            <RotateCcw size={13} />
                            Record refund
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredPayments.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No payments match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Wide lively Modal for Adding / Editing Payment Method */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingMethodId !== null
            ? "Edit payment method"
            : "Add payment method"
        }
        subtitle="Let customers send money to a phone number or a bank account."
        icon={CreditCard}
        size="lg"
      >
        <form onSubmit={saveMethod} className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Payment channel
            </p>
            <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
              {[
                {
                  wallet: true,
                  label: "Mobile wallet",
                  hint: "Customers send to a phone number",
                },
                {
                  wallet: false,
                  label: "Bank transfer",
                  hint: "Customers pay into a bank account",
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-pressed={walletSelected === item.wallet}
                  onClick={() => chooseChannel(item.wallet)}
                  className={`rounded-xl border p-3 text-left transition ${
                    walletSelected === item.wallet
                      ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15"
                      : "border-slate-200 bg-surface hover:border-slate-300"
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{item.hint}</p>
                </button>
              ))}
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {walletSelected ? "Wallet" : "Bank"}
            </legend>
            <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:grid-cols-4">
              {(walletSelected
                ? WALLETS.map((wallet) => ({
                    name: wallet.name,
                    hint: wallet.bank,
                    bank: findBank(wallet.bank),
                    active: selectedWallet === wallet,
                    choose: () => chooseWallet(wallet),
                  }))
                : BANKS.map((bank) => ({
                    name: bank.name,
                    hint: "",
                    bank,
                    active: selectedBank === bank,
                    choose: () => pick("EFT", bank.name, bank.name),
                  }))
              ).map((item) => (
                <button
                  key={item.name}
                  type="button"
                  aria-pressed={item.active}
                  onClick={item.choose}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left text-xs font-bold text-slate-900 transition ${
                    item.active
                      ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15"
                      : "border-slate-200 bg-surface hover:border-slate-300"
                  }`}
                >
                  {item.bank && <BankImage bank={item.bank} />}
                  <span className="min-w-0">
                    {item.name}
                    {item.hint && (
                      <span className="block font-medium text-slate-500">
                        {item.hint}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Display name *
              </label>
              <TextInput
                kind="text"
                required
                minLength={2}
                value={form.display_name}
                onChange={(e) =>
                  setForm({ ...form, display_name: e.target.value })
                }
                placeholder={
                  walletSelected ? "e.g. My eWallet" : "e.g. FNB Business Cheque"
                }
                className={fieldClass}
              />
            </div>

            {walletSelected ? (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Phone number *
                </label>
                <TextInput
                  kind="phone"
                  required
                  value={form.phone_number}
                  onChange={(e) =>
                    setForm({ ...form, phone_number: e.target.value })
                  }
                  placeholder="e.g. +264 81 123 4567"
                  className={fieldClass}
                />
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Bank name (if yours isn&apos;t shown above)
                </label>
                <TextInput
                  kind="text"
                  value={form.bank_name}
                  onChange={(e) =>
                    setForm({ ...form, bank_name: e.target.value })
                  }
                  placeholder="e.g. First National Bank"
                  className={fieldClass}
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {walletSelected ? "Recipient name" : "Account holder"}
              </label>
              <TextInput
                kind="text"
                value={form.account_holder}
                onChange={(e) =>
                  setForm({ ...form, account_holder: e.target.value })
                }
                placeholder="e.g. Northstar Learning CC"
                className={fieldClass}
              />
            </div>

            {!walletSelected && (
              <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Account number
                </label>
                <TextInput
                  kind="text"
                  value={form.account_number}
                  onChange={(e) =>
                    setForm({ ...form, account_number: e.target.value })
                  }
                  className={fieldClass}
                />
              </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Branch code
                  </label>
                  <TextInput
                    kind="text"
                    value={form.branch_code}
                    onChange={(e) =>
                      setForm({ ...form, branch_code: e.target.value })
                    }
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Phone number (optional)
                  </label>
                  <TextInput
                    kind="phone"
                    value={form.phone_number}
                    onChange={(e) =>
                      setForm({ ...form, phone_number: e.target.value })
                    }
                    placeholder="+264 ..."
                    className={fieldClass}
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Customer instructions
              </label>
              <TextArea
                rows={2}
                value={form.instructions}
                onChange={(e) =>
                  setForm({ ...form, instructions: e.target.value })
                }
                placeholder="e.g. Use your booking reference BK-... as the payment reference and WhatsApp/enter your PIN confirmation."
                className="w-full resize-none rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
          </div>

          {modalError && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {modalError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-full rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:w-auto sm:py-2.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 sm:w-auto sm:py-2.5"
            >
              {pending
                ? "Saving..."
                : editingMethodId !== null
                  ? "Save changes"
                  : "Add payment method"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        inputLabel={confirmState?.inputLabel}
        inputPlaceholder={confirmState?.inputPlaceholder}
        inputDefaultValue={confirmState?.inputDefaultValue}
        pending={confirmPending}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
