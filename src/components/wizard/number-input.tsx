"use client";
import * as React from "react";
import { InputWithUnit, Input } from "@/components/ui/input";

function fmt(v: number | null | undefined, scale: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "";
  return String(Number((v * scale).toFixed(4)));
}

/**
 * Numeric text input that keeps the user's raw text while focused and
 * emits a parsed number (÷ scale). Empty → null when `nullable`, else NaN
 * (which the zod schema reports as "must be a number").
 */
export const NumberInput = React.forwardRef<
  HTMLInputElement,
  {
    value: number | null | undefined;
    onChange: (v: number | null) => void;
    onBlur?: () => void;
    unit?: React.ReactNode;
    /** UI value = API value × scale (e.g. 1000 for m → mm). */
    scale?: number;
    nullable?: boolean;
    placeholder?: string;
    id?: string;
    invalid?: boolean;
    disabled?: boolean;
    integer?: boolean;
    className?: string;
    "aria-label"?: string;
  }
>(function NumberInput(
  { value, onChange, onBlur, unit, scale = 1, nullable, placeholder, id, invalid, disabled, integer, className, ...rest },
  ref,
) {
  const [text, setText] = React.useState<string | null>(null);
  const display = text ?? fmt(value, scale);
  const props = {
    ref,
    id,
    inputMode: (integer ? "numeric" : "decimal") as "numeric" | "decimal",
    value: display,
    placeholder,
    disabled,
    "aria-invalid": invalid || undefined,
    "aria-label": rest["aria-label"],
    onFocus: () => setText(fmt(value, scale)),
    onBlur: () => {
      setText(null);
      onBlur?.();
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/,/g, "");
      if (!/^-?\d*\.?\d*$/.test(raw)) return;
      setText(raw);
      if (raw === "" || raw === "-" || raw === ".") {
        onChange(nullable ? null : Number.NaN);
        return;
      }
      const n = Number(raw);
      onChange(Number.isFinite(n) ? Number((n / scale).toFixed(6)) : Number.NaN);
    },
  };
  return unit ? (
    <InputWithUnit unit={unit} className={className} {...props} />
  ) : (
    <Input className={["tabular", className].filter(Boolean).join(" ")} {...props} />
  );
});
