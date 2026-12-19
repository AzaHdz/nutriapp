"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";

export type FormulaStep = { label: string; value: string };

/**
 * "Cómo se calculó": an ⓘ button that opens a small card with the formula, its
 * citation and the numbers that went in. Closes on outside click or Escape.
 */
export function FormulaInfo({
  title,
  citation,
  note,
  steps,
  className,
  align = "left",
}: {
  title: string;
  citation?: string;
  note?: string;
  steps?: FormulaStep[];
  className?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={ref} className={cn("relative inline-flex align-middle", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Cómo se calculó: ${title}`}
        title="Cómo se calculó"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex size-[18px] items-center justify-center rounded-full border text-[10.5px] font-semibold leading-none transition-colors print:hidden",
          open
            ? "border-primary-soft-brd bg-primary-soft text-primary"
            : "border-border-strong text-text-3 hover:bg-surface-3 hover:text-text"
        )}
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="dialog"
          aria-label={`Cómo se calculó: ${title}`}
          className={cn(
            "absolute top-[calc(100%+6px)] z-20 w-[min(300px,80vw)] rounded-card border border-border bg-surface p-3.5 text-left text-[12.5px] font-normal normal-case tracking-normal text-text-2 shadow-lg",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-text-3">Cómo se calculó</span>
          <span className="mt-1 block font-semibold text-text">{title}</span>
          {citation && <span className="block text-[11.5px] text-text-3">{citation}</span>}
          {note && <span className="mt-1.5 block">{note}</span>}
          {steps && steps.length > 0 && (
            <span className="mt-2 block border-t border-border pt-2">
              {steps.map((s) => (
                <span key={s.label} className="flex justify-between gap-3 py-0.5">
                  <span className="text-text-3">{s.label}</span>
                  <span className="font-mono tabular-nums text-text">{s.value}</span>
                </span>
              ))}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
