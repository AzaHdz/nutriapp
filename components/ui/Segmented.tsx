"use client";

import { cn } from "./cn";

/** Segmented control: one choice among a few, as pills. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-pill border px-3 py-1.5 text-[12.5px] whitespace-nowrap transition-colors",
            o.value === value
              ? "border-primary-soft-brd bg-primary-soft font-semibold text-primary"
              : "border-border-strong font-medium text-text-2 hover:bg-surface-3",
            o.disabled && "cursor-not-allowed opacity-45 hover:bg-transparent"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
