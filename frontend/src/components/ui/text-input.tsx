"use client";

import { useId, type ComponentProps } from "react";
import { textError, type TextKind } from "@/lib/text-rules";

const invalidClass =
  "aria-invalid:border-red-500! aria-invalid:ring-red-500/10!";

export function useTextCheck(kind: TextKind | null, value: unknown) {
  const id = useId();
  const error = kind ? textError(kind, String(value ?? "")) : "";
  return {
    field: {
      ref: (element: HTMLInputElement | HTMLTextAreaElement | null) => {
        element?.setCustomValidity(error);
      },
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? id : undefined,
    },
    note: error && (
      <span
        id={id}
        role="alert"
        className="mt-1.5 block text-xs font-medium text-red-600"
      >
        {error}
      </span>
    ),
  };
}

export function TextInput({
  kind,
  className = "",
  ...props
}: Omit<ComponentProps<"input">, "ref"> & { kind: TextKind }) {
  const { field, note } = useTextCheck(kind, props.value);
  return (
    <>
      <input {...props} {...field} className={`${className} ${invalidClass}`} />
      {note}
    </>
  );
}

export function TextArea({
  className = "",
  ...props
}: Omit<ComponentProps<"textarea">, "ref">) {
  const { field, note } = useTextCheck("text", props.value);
  return (
    <>
      <textarea
        {...props}
        {...field}
        className={`${className} ${invalidClass}`}
      />
      {note}
    </>
  );
}
