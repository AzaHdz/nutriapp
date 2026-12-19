import type { Gender } from "@prisma/client";
import { classifyBodyFat } from "@/lib/bodyFat";
import { cn } from "@/components/ui/cn";

const toneBox = {
  in: "border-range-in/40 bg-range-in/10 text-range-in",
  out: "border-range-out/40 bg-range-out/10 text-range-out",
  critical: "border-range-critical/40 bg-range-critical/10 text-range-critical",
} as const;

/**
 * Healthy body fat ranges for the patient's age and sex (Gallagher et al. 2000),
 * with the band the result falls in highlighted, so the nutritionist compares the
 * result directly against the reference.
 */
export function BodyFatReference({
  pct,
  age,
  gender,
  className,
}: {
  pct: number;
  age: number;
  gender: Gender;
  className?: string;
}) {
  const { label, reference } = classifyBodyFat(pct, age, gender);
  const who = gender === "FEMALE" ? "mujeres" : gender === "MALE" ? "hombres" : "promedio hombres/mujeres";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="grid grid-cols-4 gap-1.5">
        {reference.bands.map((b) => (
          <div
            key={b.label}
            className={cn(
              "rounded-ctl border px-2 py-1.5 text-center text-[11.5px]",
              b.label === label ? cn(toneBox[b.range], "font-semibold") : "border-border text-text-3"
            )}
          >
            <div>{b.label}</div>
            <div className="font-mono tabular-nums">{b.text}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-text-3">
        Referencia para {who} de {reference.group} (Gallagher et al., 2000)
        {reference.approximate ? " · aproximada para esta edad o sexo" : ""}.
      </p>
    </div>
  );
}
