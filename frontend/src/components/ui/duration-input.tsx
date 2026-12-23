"use client";

import NumberInput from "@/components/ui/number-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-surface py-3 pl-4 pr-11 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

export default function DurationInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (minutes: number) => void;
}) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  const parts = [
    { unit: "hr", name: "hours", shown: hours, max: 24, size: 60, rest: minutes },
    { unit: "min", name: "minutes", shown: minutes, max: 59, size: 1, rest: hours * 60 },
  ];

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">
        {label}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {parts.map((part) => (
          <label key={part.unit} className="relative">
            <NumberInput

              inputMode="numeric"
              min={0}
              max={part.max}
              aria-label={`${label.replace(" *", "")}, ${part.name}`}
              value={String(part.shown)}
              onChange={(event) => {
                const typed = Math.min(
                  part.max,
                  Math.max(0, Math.trunc(Number(event.target.value)) || 0),
                );
                onChange(Math.min(1440, typed * part.size + part.rest));
              }}
              className={fieldClass}
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">
              {part.unit}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
