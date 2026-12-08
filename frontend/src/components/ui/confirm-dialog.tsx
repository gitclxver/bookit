"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";

export type ConfirmTone = "primary" | "success" | "warning" | "danger";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  pending?: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputDefaultValue?: string;
  inputRequired?: boolean;
  onConfirm: (inputValue: string) => void | Promise<void>;
  onCancel: () => void;
}

const TONE_STYLES: Record<
  ConfirmTone,
  { badge: string; button: string; Icon: typeof Info }
> = {
  primary: {
    badge: "bg-blue-50 text-blue-600 ring-1 ring-blue-100",
    button: "bg-blue-600 hover:bg-blue-700 text-white shadow-sm",
    Icon: Info,
  },
  success: {
    badge: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100",
    button: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
    Icon: CheckCircle2,
  },
  warning: {
    badge: "bg-amber-50 text-amber-600 ring-1 ring-amber-100",
    button: "bg-amber-600 hover:bg-amber-700 text-white shadow-sm",
    Icon: AlertTriangle,
  },
  danger: {
    badge: "bg-red-50 text-red-600 ring-1 ring-red-100",
    button: "bg-red-600 hover:bg-red-700 text-white shadow-sm",
    Icon: ShieldAlert,
  },
};

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  pending = false,
  inputLabel,
  inputPlaceholder,
  inputDefaultValue = "",
  inputRequired = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [inputValue, setInputValue] = useState(inputDefaultValue);

  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, pending, onCancel]);

  if (!open) return null;

  const { badge, button, Icon } = TONE_STYLES[tone];

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onConfirm(inputValue);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onCancel();
      }}
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-slate-200/80 bg-white p-5 shadow-[0_24px_70px_rgba(15,23,42,.24)] transition-all sm:rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${badge}`}
            >
              <Icon size={21} />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {inputLabel && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {inputLabel}
              </label>
              <input
                value={inputValue}
                required={inputRequired}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={inputPlaceholder}
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
              />
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={pending}
              onClick={onCancel}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={pending}
              className={`rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${button}`}
            >
              {pending ? "Working..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
