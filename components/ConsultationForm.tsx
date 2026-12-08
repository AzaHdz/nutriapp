"use client";

import { useState, useTransition } from "react";
import { createConsultation } from "@/app/actions/consultations";
import { bmi, bmrMifflin, ACTIVITY_FACTORS, classifyBmi } from "@/lib/calculations";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Button } from "@/components/ui/Button";
import type { Gender } from "@prisma/client";

/** New consultation form with live BMI and TEE (GET) calculation. */
export function ConsultationForm({
  patientId,
  age,
  gender,
}: {
  patientId: string;
  age: number;
  gender: Gender;
}) {
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the new consultation and never returns
      const r = await createConsultation(formData);
      if (r && !r.ok) setError(r.error);
    });
  }

  const w = parseFloat(weight);
  const h = parseFloat(height);
  const hasBasics = w > 0 && h > 0;
  const bmiValue = hasBasics ? bmi(w, h) : null;
  const bmiClass = bmiValue != null ? classifyBmi(bmiValue) : null;
  // Total energy expenditure (GET in the UI), assuming a sedentary activity factor
  const tee = hasBasics
    ? Math.round(bmrMifflin({ weightKg: w, heightCm: h, age, gender }) * ACTIVITY_FACTORS.sedentary)
    : null;

  const rangeText = { in: "text-range-in", out: "text-range-out", critical: "text-range-critical" } as const;

  return (
    <form action={onSubmit} className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <input type="hidden" name="patientId" value={patientId} />

      {/* Left column */}
      <div className="flex flex-col gap-4">
        <Card className="p-5">
          <div className="mb-3.5 flex items-baseline justify-between">
            <span className="font-display text-[15px] font-bold text-text">Antropometría</span>
            <span className="text-[11.5px] text-text-3">Los cálculos se actualizan al escribir</span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Peso *" htmlFor="weight">
              <NumberInput id="weight" name="weight" unit="kg" decimals={1} required value={weight} onValueChange={setWeight} placeholder="79.5" />
            </Field>
            <Field label="Altura *" htmlFor="height">
              <NumberInput id="height" name="height" unit="cm" decimals={1} required value={height} onValueChange={setHeight} placeholder="175" />
            </Field>
            <Field label="Grasa corporal" htmlFor="bodyFatPct">
              <NumberInput id="bodyFatPct" name="bodyFatPct" unit="%" decimals={1} />
            </Field>
            <Field label="Cintura" htmlFor="waist">
              <NumberInput id="waist" name="waist" unit="cm" decimals={1} />
            </Field>
            <Field label="Cadera" htmlFor="hip">
              <NumberInput id="hip" name="hip" unit="cm" decimals={1} />
            </Field>
            <Field label="Brazo" htmlFor="arm">
              <NumberInput id="arm" name="arm" unit="cm" decimals={1} />
            </Field>
          </div>

          {/* "Calculado" strip */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-ctl bg-surface-2 px-4 py-2.5 text-[13px]">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-3">Calculado</span>
            <span className="text-text-2">
              IMC{" "}
              <b className={`font-mono tabular-nums ${bmiClass ? rangeText[bmiClass.range] : "text-text"}`}>
                {bmiValue != null ? bmiValue.toFixed(1) : "—"}
              </b>
              {bmiClass && <span className="ml-1 text-text-3">{bmiClass.label}</span>}
            </span>
            <span className="text-text-2">
              GET <b className="font-mono tabular-nums text-text">{tee != null ? tee.toLocaleString("es-MX") : "—"}</b>
              <span className="ml-1 text-text-3">kcal</span>
            </span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3.5 font-display text-[15px] font-bold text-text">Diagnóstico y objetivos</div>
          <div className="flex flex-col gap-4">
            <Field label="Diagnóstico" htmlFor="diagnosis">
              <Textarea
                id="diagnosis"
                name="diagnosis"
                rows={2}
                maxLength={2000}
                placeholder="Ej. sobrepeso grado I, resistencia a la insulina"
              />
            </Field>
            <Field label="Resultados" htmlFor="results" hint="Interpretación de las mediciones o laboratorios.">
              <Textarea
                id="results"
                name="results"
                rows={2}
                maxLength={2000}
                placeholder="Ej. bajó 1.5 kg y 2 cm de cintura desde la consulta anterior"
              />
            </Field>
            <Field label="Objetivos *" htmlFor="goals">
              <Textarea
                id="goals"
                name="goals"
                rows={2}
                required
                maxLength={2000}
                placeholder="Ej. pérdida de grasa gradual, mejorar energía"
              />
            </Field>
          </div>
        </Card>
      </div>

      {/* Right column */}
      <div className="flex flex-col gap-4">
        <Card className="p-5">
          <div className="mb-3.5 font-display text-[15px] font-bold text-text">Restricciones para la IA</div>
          <Field
            label="Alergias, intolerancias y preferencias"
            htmlFor="restrictions"
            hint="Sepáralas con comas. Ej: alergia a nuez, intolerancia a lactosa, no come res"
          >
            <Textarea
              id="restrictions"
              name="restrictions"
              rows={4}
              placeholder="Ej. intolerancia a la lactosa, no come cerdo"
            />
          </Field>
          <div className="mt-4 rounded-ctl border border-primary-soft-brd bg-primary-soft p-3 text-[12.5px] text-text-2">
            <b className="text-primary">✦ La IA usará este contexto.</b> El plan saldrá en borrador:
            nada llega al paciente sin tu aprobación.
          </div>
        </Card>

        {error && (
          <div className="rounded-ctl border border-danger-brd bg-danger-soft px-4 py-3 text-[13px] text-danger">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar consulta"}
          </Button>
        </div>
      </div>
    </form>
  );
}
