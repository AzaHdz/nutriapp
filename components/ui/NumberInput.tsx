"use client";

import { useState } from "react";
import { cn } from "./cn";
import { controlBase } from "./Input";
import { sanitizeDecimal, sanitizePhone } from "@/lib/format";

type BaseProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "defaultValue" | "onChange"
>;

/** Numeric field that only lets numbers in. `type="number"` doesn't do it:
 *  Safari takes "80kg" as typed, and Chrome turns it into an empty value without
 *  saying why. This is a text field with a numeric keypad (`inputMode`) that
 *  drops everything else as it is typed or pasted.
 *
 *  `unit` sits fixed inside the field ("kg", "cm"), so it reads as part of it but
 *  can't be typed. `decimals={0}` accepts digits only. Works controlled (`value` +
 *  `onValueChange`) or uncontrolled (`defaultValue`, read from the form). */
export function NumberInput({
  value,
  defaultValue,
  onValueChange,
  decimals,
  unit,
  className,
  ...props
}: BaseProps & {
  value?: string;
  defaultValue?: string | number | null;
  onValueChange?: (value: string) => void;
  decimals?: number;
  unit?: string;
}) {
  const [inner, setInner] = useState(defaultValue == null ? "" : String(defaultValue));
  const current = value ?? inner;

  return (
    <span className="relative flex items-center">
      <input
        type="text"
        inputMode={decimals === 0 ? "numeric" : "decimal"}
        autoComplete="off"
        value={current}
        onChange={(e) => {
          const v = sanitizeDecimal(e.target.value, decimals);
          if (value === undefined) setInner(v);
          onValueChange?.(v);
        }}
        className={cn(controlBase, "tabular-nums", unit && "pr-11", className)}
        {...props}
      />
      {unit && (
        <span className="pointer-events-none absolute right-3 text-xs text-text-3">{unit}</span>
      )}
    </span>
  );
}

/** Phone field: numeric keypad, and only digits, spaces and + ( ) - get in.
 *  The real check (that it is a valid MX number) is server-side, with normalizeMxPhone. */
export function PhoneInput({
  defaultValue,
  className,
  ...props
}: BaseProps & { defaultValue?: string | null }) {
  const [v, setV] = useState(defaultValue ?? "");
  return (
    <input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={v}
      onChange={(e) => setV(sanitizePhone(e.target.value))}
      className={cn(controlBase, className)}
      {...props}
    />
  );
}
