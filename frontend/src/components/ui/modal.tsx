"use client";

import { useEffect, type ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  size?: "md" | "lg" | "xl";
  onClose: () => void;
  children: ReactNode;
}

const SIZE_CLASSES = {
  md: "max-w-2xl",
  lg: "max-w-3xl",
  xl: "max-w-4xl",
};

export default function Modal({
  open,
  title,
  subtitle,
  icon: Icon,
  size = "lg",
  onClose,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${SIZE_CLASSES[size]} overflow-hidden rounded-t-3xl border border-slate-200/80 bg-white shadow-[0_28px_80px_rgba(15,23,42,.24)] sm:my-auto sm:rounded-3xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 px-4 py-4 sm:px-7 sm:py-5">
          <div className="flex items-start gap-3">
            {Icon && (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm shadow-blue-600/20 sm:h-11 sm:w-11">
                <Icon size={20} />
              </div>
            )}
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-xl">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:mt-1 sm:text-sm">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={20} />
          </button>
        </div>

        <div className="max-h-[82dvh] overflow-y-auto p-4 sm:max-h-[calc(100vh-8rem)] sm:p-7">
          {children}
        </div>
      </div>
    </div>
  );
}
