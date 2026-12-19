"use client";

import { useState, useTransition } from "react";
import { createConsultation } from "@/app/actions/consultations";
import { bmi, bmr, ACTIVITY_FACTORS, ACTIVITY_LABELS, classifyBmi } from "@/lib/calculations";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Textarea } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { BodyFatReference } from "@/components/BodyFatReference";
import { classifyBodyFat, resolveBodyFat, skinfoldCount } from "@/lib/bodyFat";
import {
  BMI_INFO,
  BMR_FORMULA_INFO,
  DENSITY_INFO,
  FAT_EQUATIONS,
  FAT_EQUATION_INFO,
  bodyFatMethodLabel,
  explainBodyFat,
  explainEnergy,
  type FatEquation,
  type FormulaDefaults,
} from "@/lib/formulas";
import { FormulaInfo } from "@/components/FormulaInfo";
import { Segmented } from "@/components/ui/Segmented";
import { Button } from "@/components/ui/Button";
import type { Gender } from "@prisma/client";

/** New consultation form with live BMI and TEE (GET) calculation. */
export function ConsultationForm({
  patientId,
  age,
  gender,
  defaults,
}: {
  patientId: string;
  age: number;
  gender: Gender;
  defaults: FormulaDefaults;
}) {
  // Per-consultation choice; starts from the nutritionist's default in Ajustes
  const [fatEquation, setFatEquation] = useState<FatEquation>(defaults.fatEquation);
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  // Fields that feed the body fat calculation
  const [m, setM] = useState({
    bodyFatPct: "",
    neck: "",
    waist: "",
    hip: "",
    biceps: "",
    triceps: "",
    subscapular: "",
    suprailiac: "",
  });
  const bind = (key: keyof typeof m) => ({
    value: m[key],
    onValueChange: (v: string) => setM((prev) => ({ ...prev, [key]: v })),
  });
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
  // Total energy expenditure (GET in the UI) with her default BMR formula and a
  // sedentary factor; the plan step lets her change both
  const basal = hasBasics ? bmr(defaults.bmrFormula, { weightKg: w, heightCm: h, age, gender }) : null;
  const tee = basal != null ? Math.round(basal * ACTIVITY_FACTORS.sedentary) : null;

  // Same rule as the server: typed > 4 skinfolds > Navy
  const n = (v: string) => (v.trim() === "" ? null : Number(v));
  const skinfolds = { biceps: n(m.biceps), triceps: n(m.triceps), subscapular: n(m.subscapular), suprailiac: n(m.suprailiac) };
  const foldsFilled = skinfoldCount(skinfolds);
  const bodyFat = hasBasics
    ? resolveBodyFat({
        gender,
        age,
        heightCm: h,
        manualPct: n(m.bodyFatPct),
        neckCm: n(m.neck),
        waistCm: n(m.waist),
        hipCm: n(m.hip),
        skinfolds,
        fatEquation,
      })
    : null;
  const bodyFatClass = bodyFat ? classifyBodyFat(bodyFat.pct, age, gender) : null;
  const navyNeeds = gender === "MALE" ? "cuello y cintura" : "cuello, cintura y cadera";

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
            <Field label="Cintura" htmlFor="waist">
              <NumberInput id="waist" name="waist" unit="cm" decimals={1} {...bind("waist")} />
            </Field>
            <Field label="Cadera" htmlFor="hip">
              <NumberInput id="hip" name="hip" unit="cm" decimals={1} {...bind("hip")} />
            </Field>
            <Field label="Cuello" htmlFor="neck">
              <NumberInput id="neck" name="neck" unit="cm" decimals={1} {...bind("neck")} />
            </Field>
            <Field label="Brazo" htmlFor="arm">
              <NumberInput id="arm" name="arm" unit="cm" decimals={1} />
            </Field>
            <Field label="Grasa corporal" htmlFor="bodyFatPct" hint="Déjalo vacío para calcularlo.">
              <NumberInput id="bodyFatPct" name="bodyFatPct" unit="%" decimals={1} {...bind("bodyFatPct")} />
            </Field>
          </div>

          {/* Skinfolds: in-person consultations. Closed <details> still submit their inputs. */}
          <details className="group mt-4 rounded-ctl border border-border" open={foldsFilled > 0 || undefined}>
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-[13px] font-medium text-text">
              <span>
                Pliegues cutáneos <span className="font-normal text-text-3">· consulta presencial</span>
              </span>
              <span className="text-text-3 transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="grid grid-cols-2 gap-4 border-t border-border px-4 py-3.5 sm:grid-cols-4">
              <Field label="Bicipital" htmlFor="skinfoldBiceps">
                <NumberInput id="skinfoldBiceps" name="skinfoldBiceps" unit="mm" decimals={1} {...bind("biceps")} />
              </Field>
              <Field label="Tricipital" htmlFor="skinfoldTriceps">
                <NumberInput id="skinfoldTriceps" name="skinfoldTriceps" unit="mm" decimals={1} {...bind("triceps")} />
              </Field>
              <Field label="Subescapular" htmlFor="skinfoldSubscapular">
                <NumberInput id="skinfoldSubscapular" name="skinfoldSubscapular" unit="mm" decimals={1} {...bind("subscapular")} />
              </Field>
              <Field label="Suprailiaco" htmlFor="skinfoldSuprailiac">
                <NumberInput id="skinfoldSuprailiac" name="skinfoldSuprailiac" unit="mm" decimals={1} {...bind("suprailiac")} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-4 py-3 text-[12.5px]">
              <span className="text-text-3">
                Densidad: <span className="text-text-2">{DENSITY_INFO.name}</span> · a % de grasa con
              </span>
              <Segmented
                label="Ecuación de densidad a % de grasa"
                value={fatEquation}
                onChange={setFatEquation}
                options={FAT_EQUATIONS.map((f) => ({ value: f, label: FAT_EQUATION_INFO[f].name }))}
              />
            </div>
          </details>
          <input type="hidden" name="fatEquation" value={fatEquation} />

          {/* "Calculado" strip */}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-ctl bg-surface-2 px-4 py-2.5 text-[13px]">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-3">Calculado</span>
            <span className="text-text-2">
              IMC{" "}
              <b className={`font-mono tabular-nums ${bmiClass ? rangeText[bmiClass.range] : "text-text"}`}>
                {bmiValue != null ? bmiValue.toFixed(1) : "—"}
              </b>
              {bmiClass && <span className="ml-1 text-text-3">{bmiClass.label}</span>}
              {bmiValue != null && (
                <FormulaInfo
                  className="ml-1.5"
                  title={BMI_INFO.name}
                  citation={BMI_INFO.citation}
                  note={BMI_INFO.note}
                  steps={[
                    { label: "Peso", value: `${w} kg` },
                    { label: "Talla", value: `${h} cm` },
                    { label: "IMC", value: bmiValue.toFixed(1) },
                  ]}
                />
              )}
            </span>
            <span className="text-text-2">
              GET <b className="font-mono tabular-nums text-text">{tee != null ? tee.toLocaleString("es-MX") : "—"}</b>
              <span className="ml-1 text-text-3">
                kcal · {BMR_FORMULA_INFO[defaults.bmrFormula].short}, sedentaria
              </span>
              {hasBasics && (
                <FormulaInfo
                  className="ml-1.5"
                  {...explainEnergy({
                    formula: defaults.bmrFormula,
                    weightKg: w,
                    heightCm: h,
                    age,
                    bmr: basal,
                    activityLabel: ACTIVITY_LABELS.sedentary,
                    activityFactor: ACTIVITY_FACTORS.sedentary,
                    tee,
                  })}
                  note={
                    basal == null
                      ? `${BMR_FORMULA_INFO[defaults.bmrFormula].name} no aplica a menores de 18 años; elige otra fórmula en el paso del plan.`
                      : "La actividad y la fórmula se ajustan en el paso previo del plan."
                  }
                />
              )}
            </span>
            <span className="text-text-2">
              % grasa{" "}
              <b className={`font-mono tabular-nums ${bodyFatClass ? rangeText[bodyFatClass.range] : "text-text"}`}>
                {bodyFat ? bodyFat.pct.toFixed(1) : "—"}
              </b>
              {bodyFat && bodyFatClass && (
                <span className="ml-1 text-text-3">
                  {bodyFatClass.label} · {bodyFatMethodLabel(bodyFat.method, bodyFat.fatEquation)}
                </span>
              )}
              {bodyFat && (
                <FormulaInfo
                  className="ml-1.5"
                  align="right"
                  {...explainBodyFat({
                    method: bodyFat.method,
                    pct: bodyFat.pct,
                    fatEquation: bodyFat.fatEquation,
                    density: bodyFat.density,
                    skinfoldSum:
                      foldsFilled === 4
                        ? skinfolds.biceps! + skinfolds.triceps! + skinfolds.subscapular! + skinfolds.suprailiac!
                        : null,
                    neckCm: n(m.neck),
                    waistCm: n(m.waist),
                    hipCm: n(m.hip),
                    heightCm: h,
                  })}
                />
              )}
            </span>
          </div>
          {foldsFilled > 0 && foldsFilled < 4 && !n(m.bodyFatPct) && (
            <p className="mt-2 text-[12px] text-text-3">
              Faltan {4 - foldsFilled} pliegue{4 - foldsFilled > 1 ? "s" : ""} para calcular con Durnin-Womersley.
            </p>
          )}
          {hasBasics && !bodyFat && foldsFilled === 0 && (
            <p className="mt-2 text-[12px] text-text-3">
              Para calcular el % de grasa: {navyNeeds} (método Navy), o los 4 pliegues.
            </p>
          )}
          {bodyFat && <BodyFatReference pct={bodyFat.pct} age={age} gender={gender} className="mt-3" />}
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
