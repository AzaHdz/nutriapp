"use client";

import { useState, useTransition } from "react";
import type { Gender } from "@prisma/client";
import { generatePlanAction } from "@/app/actions/consultations";
import {
  ACTIVITY_FACTORS,
  ACTIVITY_LABELS,
  bmr,
  bmrFormulaApplies,
  type ActivityLevel,
} from "@/lib/calculations";
import { BMR_FORMULAS, BMR_FORMULA_INFO, explainEnergy, type BmrFormula } from "@/lib/formulas";
import { FormulaInfo } from "@/components/FormulaInfo";
import {
  MACROS,
  MACRO_LABELS,
  gramsToPct,
  pctToGrams,
  type Macro,
  type MacroSplit,
} from "@/lib/macros";
import { DEFAULT_PLAN_SETTINGS, type PlanSettings } from "@/lib/planSettings";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Button } from "@/components/ui/Button";
import { Segmented } from "@/components/ui/Segmented";
import { cn } from "@/components/ui/cn";

type MacroMode = "pct" | "g";

const fmt = (n: number) => Math.round(n).toLocaleString("es-MX");

/**
 * The step before generating a plan: the nutritionist sees TMB and GET, fixes
 * the kcal target, the number of meals (3–7) and the macro split, and only then
 * calls the AI. The model builds the menu around these numbers; it no longer
 * picks them.
 *
 * With a plan already generated it starts folded, as a summary line with a
 * "Cambiar y regenerar" button.
 */
export function PlanSetup({
  consultationId,
  hasPlan,
  saved,
  defaultFormula,
  patient,
}: {
  consultationId: string;
  hasPlan: boolean;
  saved: PlanSettings | null;
  /** Her default from Ajustes, used when this consultation has no saved settings. */
  defaultFormula: BmrFormula;
  patient: { weightKg: number; heightCm: number; age: number; gender: Gender };
}) {
  const initial = saved ?? { ...DEFAULT_PLAN_SETTINGS, formula: defaultFormula };
  // Valencia is for adults only: minors start on Mifflin
  const initialFormula = bmrFormulaApplies(initial.formula, patient.age) ? initial.formula : "mifflin";

  const [open, setOpen] = useState(!hasPlan);
  const [formula, setFormula] = useState<BmrFormula>(initialFormula);
  const [activity, setActivity] = useState<ActivityLevel>(initial.activity);
  const [mealsCount, setMealsCount] = useState(initial.mealsCount);

  // Never null here: a formula that doesn't apply can't be picked
  const basal = bmr(formula, patient) ?? 0;
  const tee = Math.round(basal * ACTIVITY_FACTORS[activity]);

  // Until she types a target, the kcal follow the GET
  const [kcalDraft, setKcalDraft] = useState<string | null>(saved ? String(saved.kcalTarget) : null);
  const kcalStr = kcalDraft ?? String(tee);
  const kcal = Number(kcalStr) || 0;

  // Macros: % is the source of truth; in grams mode the drafts are grams
  const [mode, setMode] = useState<MacroMode>("pct");
  const [pct, setPct] = useState<MacroSplit>(initial.macroPct);
  const [gramDrafts, setGramDrafts] = useState<Record<Macro, string> | null>(null);

  function switchMode(next: MacroMode) {
    if (next === mode) return;
    setGramDrafts(
      next === "g"
        ? {
            protein: String(pctToGrams(kcal, pct.protein, "protein")),
            carbs: String(pctToGrams(kcal, pct.carbs, "carbs")),
            fat: String(pctToGrams(kcal, pct.fat, "fat")),
          }
        : null
    );
    setMode(next);
  }

  function setMacro(m: Macro, raw: string) {
    if (mode === "pct") {
      setPct((p) => ({ ...p, [m]: Number(raw) || 0 }));
    } else {
      setGramDrafts((d) => ({ ...(d as Record<Macro, string>), [m]: raw }));
      setPct((p) => ({ ...p, [m]: gramsToPct(kcal, Number(raw) || 0, m) }));
    }
  }

  // In grams mode the grams stay fixed when the kcal change, so the % follow them
  function setKcal(raw: string) {
    setKcalDraft(raw);
    if (mode === "g" && gramDrafts) {
      const k = Number(raw) || 0;
      setPct({
        protein: gramsToPct(k, Number(gramDrafts.protein) || 0, "protein"),
        carbs: gramsToPct(k, Number(gramDrafts.carbs) || 0, "carbs"),
        fat: gramsToPct(k, Number(gramDrafts.fat) || 0, "fat"),
      });
    }
  }

  const pctSum = Math.round((pct.protein + pct.carbs + pct.fat) * 10) / 10;
  const diff = kcal - tee;

  let problem: string | null = null;
  if (kcal < 800 || kcal > 6000) problem = "Las kcal objetivo deben estar entre 800 y 6000.";
  else if (Math.abs(pctSum - 100) > 1)
    problem = `Los macros suman ${pctSum}%; deben sumar 100%.`;
  else if (MACROS.some((m) => pct[m] < 5 || pct[m] > 80))
    problem = "Cada macro debe estar entre 5% y 80%.";

  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function generate() {
    setError(null);
    const settings: PlanSettings = {
      formula,
      activity,
      kcalTarget: Math.round(kcal),
      mealsCount,
      // Rounded to one decimal so the server's 100% check sees what she saw
      macroPct: {
        protein: Math.round(pct.protein * 10) / 10,
        carbs: Math.round(pct.carbs * 10) / 10,
        fat: Math.round(pct.fat * 10) / 10,
      },
    };
    startTransition(async () => {
      try {
        const r = await generatePlanAction(consultationId, settings);
        if (!r.ok) setError(r.error);
        else setOpen(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al generar el plan");
      }
    });
  }

  if (!open) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="text-[13px] text-text-2">
          <span className="font-semibold text-text">Parámetros del plan</span>
          {saved && (
            <span className="ml-2 tabular-nums">
              {BMR_FORMULA_INFO[saved.formula].short} · {fmt(saved.kcalTarget)} kcal · {saved.mealsCount} tiempos · P {saved.macroPct.protein}% / C{" "}
              {saved.macroPct.carbs}% / G {saved.macroPct.fat}%
            </span>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          Cambiar y regenerar
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <span className="font-display text-[15px] font-bold text-text">Parámetros del plan</span>
        {hasPlan && (
          <button type="button" onClick={() => setOpen(false)} className="text-[12.5px] text-text-3 hover:text-text">
            Cancelar
          </button>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {/* Energy expenditure */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fórmula de gasto basal" htmlFor="formula">
            <Segmented
              label="Fórmula de gasto basal"
              value={formula}
              onChange={setFormula}
              options={BMR_FORMULAS.map((f) => {
                const applies = bmrFormulaApplies(f, patient.age);
                return {
                  value: f,
                  label: BMR_FORMULA_INFO[f].name,
                  disabled: !applies,
                  title: applies ? BMR_FORMULA_INFO[f].citation : "Solo para 18 años o más",
                };
              })}
            />
            <p className="mt-1.5 text-[12px] text-text-3">
              {BMR_FORMULA_INFO[formula].citation}
              {!bmrFormulaApplies("valencia", patient.age) && " · Valencia solo aplica a 18 años o más."}
            </p>
          </Field>
          <Field label="Actividad física" htmlFor="activity">
            <Select id="activity" value={activity} onChange={(e) => setActivity(e.target.value as ActivityLevel)}>
              {(Object.keys(ACTIVITY_FACTORS) as ActivityLevel[]).map((a) => (
                <option key={a} value={a}>
                  {ACTIVITY_LABELS[a]} · ×{ACTIVITY_FACTORS[a]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-ctl bg-surface-2 px-4 py-2.5 text-[13px]">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-text-3">Calculado</span>
          <span className="text-text-2">
            TMB <b className="font-mono tabular-nums text-text">{fmt(basal)}</b> <span className="text-text-3">kcal</span>
          </span>
          <span className="text-text-2">
            GET <b className="font-mono tabular-nums text-text">{fmt(tee)}</b> <span className="text-text-3">kcal</span>
          </span>
          <FormulaInfo
            {...explainEnergy({
              formula,
              weightKg: patient.weightKg,
              heightCm: patient.heightCm,
              age: patient.age,
              bmr: basal,
              activityLabel: ACTIVITY_LABELS[activity],
              activityFactor: ACTIVITY_FACTORS[activity],
              tee,
            })}
          />
        </div>

        {/* Target */}
        <Field label="Kcal objetivo" htmlFor="kcalTarget">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-36">
              <NumberInput id="kcalTarget" unit="kcal" decimals={0} value={kcalStr} onValueChange={setKcal} />
            </div>
            <Segmented
              label="Ajuste sobre el GET"
              value={diff === -500 ? -500 : diff === -300 ? -300 : diff === 0 ? 0 : diff === 300 ? 300 : NaN}
              onChange={(d) => setKcal(String(tee + d))}
              options={[
                { value: -500, label: "−500" },
                { value: -300, label: "−300" },
                { value: 0, label: "Mantener" },
                { value: 300, label: "+300" },
              ]}
            />
          </div>
          <p className="mt-1.5 text-[12px] tabular-nums text-text-3">
            {diff === 0
              ? "Igual al GET."
              : `${diff > 0 ? "+" : "−"}${fmt(Math.abs(diff))} kcal (${diff > 0 ? "+" : "−"}${
                  tee > 0 ? Math.round((Math.abs(diff) / tee) * 100) : 0
                }%) respecto al GET.`}
          </p>
        </Field>

        <Field label="Tiempos de comida" htmlFor="mealsCount">
          <Segmented
            label="Tiempos de comida"
            value={mealsCount}
            onChange={setMealsCount}
            options={[3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))}
          />
        </Field>

        {/* Macros */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-text">Macronutrientes</span>
            <Segmented
              label="Capturar macros en"
              value={mode}
              onChange={switchMode}
              options={[
                { value: "pct", label: "%" },
                { value: "g", label: "Gramos" },
              ]}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {MACROS.map((m) => {
              const grams = pctToGrams(kcal, pct[m], m);
              return (
                <Field key={m} label={MACRO_LABELS[m]} htmlFor={`macro-${m}`}>
                  <NumberInput
                    id={`macro-${m}`}
                    unit={mode === "pct" ? "%" : "g"}
                    decimals={mode === "pct" ? 1 : 0}
                    value={mode === "pct" ? String(pct[m]) : (gramDrafts?.[m] ?? String(grams))}
                    onValueChange={(v) => setMacro(m, v)}
                  />
                  <p className="mt-1 text-[12px] tabular-nums text-text-3">
                    {mode === "pct" ? `${fmt(grams)} g` : `${pct[m]}%`}
                  </p>
                </Field>
              );
            })}
          </div>
          <p
            className={cn(
              "mt-1 text-[12px] tabular-nums",
              Math.abs(pctSum - 100) > 1 ? "text-danger" : "text-text-3"
            )}
          >
            Suma: {pctSum}%
          </p>
        </div>

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={pending || problem !== null} onClick={generate}>
              {pending ? "Generando plan…" : hasPlan ? "Regenerar plan con IA" : "Generar plan con IA"}
            </Button>
            {problem && <span className="text-[12.5px] text-danger">{problem}</span>}
          </div>
          {pending && (
            <p className="text-xs text-text-3">
              Esto puede tomar alrededor de un minuto. El plan es un borrador: revísalo antes de aprobar.
            </p>
          )}
          {hasPlan && !pending && (
            <p className="text-xs text-text-3">Regenerar reemplaza el plan actual y sus ediciones.</p>
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </div>
    </Card>
  );
}
