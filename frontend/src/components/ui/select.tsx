"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";

export default function Select({
  id,
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  id?: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.findIndex((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    list.current?.scrollIntoView({ block: "nearest" });
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [open]);

  function show() {
    button.current?.focus();
    setActive(Math.max(0, selected));
    setOpen(true);
  }

  function choose(index: number) {
    setOpen(false);
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
  }

  function move(index: number) {
    const next = Math.min(options.length - 1, Math.max(0, index));
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  function handleKey(event: KeyboardEvent) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!open) {
      if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) return;
      event.preventDefault();
      show();
      return;
    }
    if (key === "Tab") {
      setOpen(false);
      return;
    }
    if (key === "Escape") {
      event.stopPropagation();
      setOpen(false);
    } else if (key === "Enter" || key === " ") choose(active);
    else if (key === "ArrowDown") move(active + 1);
    else if (key === "ArrowUp") move(active - 1);
    else if (key === "Home") move(0);
    else if (key === "End") move(options.length - 1);
    else if (key.length === 1) {
      const recent = event.timeStamp - typed.current.at < 700;
      const text = (recent ? typed.current.text : "") + key.toLowerCase();
      typed.current = { text, at: event.timeStamp };
      const match = options.findIndex((option) =>
        option.label.toLowerCase().startsWith(text),
      );
      if (match >= 0) move(match);
    } else return;
    event.preventDefault();
  }

  return (
    <div className="relative">
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={`${label}: ${options[selected]?.label ?? ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={handleKey}
        onKeyUp={(event) => {
          if (event.key === " ") event.preventDefault();
        }}
        onBlur={() => setOpen(false)}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-surface px-4 py-3 text-left text-sm font-normal text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 ${open ? "border-blue-500 ring-4 ring-blue-500/10" : "border-slate-200"} ${className}`}
      >
        <span className="truncate">{options[selected]?.label}</span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-blue-600 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={label}
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-60 scroll-my-2 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-surface p-1.5 shadow-[0_18px_40px_-16px_rgba(30,18,72,.35)] transition duration-150 ease-out motion-safe:starting:-translate-y-1 motion-safe:starting:opacity-0"
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(index)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm ${index === active ? "bg-blue-50" : ""} ${index === selected ? "font-semibold text-blue-700" : "font-normal text-slate-700"}`}
            >
              <span className="min-w-0 break-words">{option.label}</span>
              {index === selected && <Check size={16} className="shrink-0" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
