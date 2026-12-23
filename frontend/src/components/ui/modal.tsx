"use client";

import { useEffect, useId, type ReactNode } from "react";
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
  const titleId = useId();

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm transition-opacity duration-200 starting:opacity-0 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${SIZE_CLASSES[size]} flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-surface shadow-[0_24px_60px_-20px_rgba(30,18,72,.45)] transition duration-300 ease-out motion-safe:starting:translate-y-6 motion-safe:starting:opacity-0 sm:rounded-[28px]`}
      >
        <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-8 sm:pb-5 sm:pt-7">
          <div className="flex min-w-0 items-center gap-3.5">
            {Icon && (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blush-50 text-blue-600 sm:h-12 sm:w-12">
                <Icon size={20} />
              </div>
            )}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-lg font-bold tracking-[-.6px] text-slate-900 sm:text-2xl"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-full bg-slate-50 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-6 pt-1 sm:px-8 sm:pb-8">
          {children}
        </div>
      </div>
    </div>
  );
}
