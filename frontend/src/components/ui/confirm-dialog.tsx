"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { TextInput } from "@/components/ui/text-input";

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
    badge: "bg-blush-50 text-blue-600",
    button: "bg-blue-600 hover:bg-blue-700 text-white",
    Icon: Info,
  },
  success: {
    badge: "bg-emerald-50 text-emerald-600",
    button: "bg-emerald-600 hover:bg-emerald-700 text-white",
    Icon: CheckCircle2,
  },
  warning: {
    badge: "bg-amber-50 text-amber-600",
    button: "bg-amber-600 hover:bg-amber-700 text-white",
    Icon: AlertTriangle,
  },
  danger: {
    badge: "bg-red-50 text-red-600",
    button: "bg-red-600 hover:bg-red-700 text-white",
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm transition-opacity duration-200 starting:opacity-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onCancel();
      }}
    >
      <div className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-surface p-6 pt-8 text-center shadow-[0_24px_60px_-20px_rgba(30,18,72,.45)] transition duration-300 ease-out motion-safe:starting:translate-y-6 motion-safe:starting:opacity-0 sm:rounded-[28px] sm:p-8">
        <div>
          <div>
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${badge}`}
            >
              <Icon size={24} />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="mt-5 text-xl font-bold tracking-[-.6px] text-slate-900"
              >
                {title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            aria-label="Close dialog"
            className="absolute right-4 top-4 rounded-full bg-slate-50 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {inputLabel && (
            <label className="block text-left text-sm font-medium text-slate-700">
              {inputLabel}
              <TextInput
                kind="text"
                value={inputValue}
                required={inputRequired}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={inputPlaceholder}
                autoFocus
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:bg-surface focus:ring-4 focus:ring-blue-500/10"
              />
            </label>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={pending}
              onClick={onCancel}
              className="flex-1 rounded-full border border-slate-200 bg-surface px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={pending}
              className={`flex-1 rounded-full px-5 py-3 text-sm font-semibold transition disabled:opacity-60 ${button}`}
            >
              {pending ? "Working..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
