"use client";

import { useState, type ComponentProps } from "react";

export default function NumberInput({
  value,
  placeholder,
  required,
  onChange,
  onClick,
  onBlur,
  ...props
}: Omit<ComponentProps<"input">, "type" | "value"> & {
  value: string | number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cleared = draft === "" && value !== "";

  return (
    <input
      inputMode={props.step ? "decimal" : "numeric"}
      {...props}
      type="number"
      required={required && !cleared}
      value={draft ?? value}
      placeholder={cleared ? String(value) : placeholder}
      onChange={(event) => {
        setDraft(event.target.value);
        onChange?.(event);
      }}
      onClick={(event) => {
        setDraft((current) => current ?? "");
        onClick?.(event);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
