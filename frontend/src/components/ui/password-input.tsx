"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTextCheck } from "@/components/ui/text-input";

type PasswordInputProps = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  className?: string;
  autoComplete?: string;
  id?: string;
  name?: string;
};

const defaultClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 pr-11 text-sm outline-none focus:border-blue-500";

export default function PasswordInput({
  value,
  onChange,
  required,
  minLength,
  placeholder,
  className,
  autoComplete,
  id,
  name,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const { field, note } = useTextCheck(
    autoComplete === "new-password" ? "password" : null,
    value,
  );

  return (
    <>
    <div className="relative">
      <input
        id={id}
        name={name}
        required={required}
        minLength={minLength}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        {...field}
        className={`${className ?? defaultClass} aria-invalid:border-red-500!`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
      >
        {visible ? <Eye size={16} /> : <EyeOff size={16} />}
      </button>
    </div>
    {note}
    </>
  );
}
