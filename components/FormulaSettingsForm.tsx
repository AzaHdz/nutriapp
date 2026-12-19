"use client";

import { useState, useTransition } from "react";
import { updateFormulaSettings } from "@/app/actions/profile";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Input";
import { Segmented } from "@/components/ui/Segmented";
import { Button } from "@/components/ui/Button";
import {
  BMR_FORMULAS,
  BMR_FORMULA_INFO,
  BODY_FAT_REFERENCE_INFO,
  DENSITY_INFO,
  FAT_EQUATIONS,
  FAT_EQUATION_INFO,
  NAVY_INFO,
  type BmrFormula,
  type FatEquation,
  type FormulaDefaults,
} from "@/lib/formulas";

/** "Fórmulas de cálculo" card in Ajustes: what new consultations and plans start from. */
export function FormulaSettingsForm({ defaults }: { defaults: FormulaDefaults }) {
  const [bmrFormula, setBmrFormula] = useState<BmrFormula>(defaults.bmrFormula);
  const [fatEquation, setFatEquation] = useState<FatEquation>(defaults.fatEquation);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  // onSubmit (not action=) so React doesn't reset the controlled select after saving
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setStatus("idle");
    setError(null);
    startTransition(async () => {
      const r = await updateFormulaSettings(formData);
      if (r.ok) setStatus("ok");
      else {
        setStatus("error");
        setError(r.error);
      }
    });
  }

  return (
    <form onSubmit={onSubmit}>
      <Card className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="font-display text-[15px] font-bold text-text">Fórmulas de cálculo</h2>
          <p className="mt-0.5 text-[12.5px] text-text-3">
            Con estas empieza cada consulta nueva. Puedes cambiarlas en cada consulta.
          </p>
        </div>

        <Field label="Gasto energético basal" htmlFor="defaultBmrFormula" hint={BMR_FORMULA_INFO[bmrFormula].citation + ". " + BMR_FORMULA_INFO[bmrFormula].note}>
          <Select
            id="defaultBmrFormula"
            name="defaultBmrFormula"
            value={bmrFormula}
            onChange={(e) => {
              setBmrFormula(e.target.value as BmrFormula);
              setStatus("idle");
            }}
          >
            {BMR_FORMULAS.map((f) => (
              <option key={f} value={f}>
                {BMR_FORMULA_INFO[f].name}
              </option>
            ))}
          </Select>
        </Field>

        <div>
          <span className="mb-1 block text-sm font-medium text-text-2">% de grasa con pliegues</span>
          <div className="rounded-ctl border border-border">
            <div className="flex items-baseline justify-between gap-3 border-b border-border px-3.5 py-2.5 text-[13px]">
              <span className="text-text-2">Densidad corporal</span>
              <span className="text-right">
                <b className="text-text">{DENSITY_INFO.name}</b>
                <span className="block text-[11.5px] text-text-3">{DENSITY_INFO.citation}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]">
              <span className="text-text-2">Densidad → % de grasa</span>
              <Segmented
                label="Ecuación de densidad a % de grasa"
                value={fatEquation}
                onChange={(v) => {
                  setFatEquation(v);
                  setStatus("idle");
                }}
                options={FAT_EQUATIONS.map((f) => ({ value: f, label: FAT_EQUATION_INFO[f].name }))}
              />
            </div>
          </div>
          <input type="hidden" name="defaultFatEquation" value={fatEquation} />
          <p className="mt-1 text-[12px] text-text-3">
            {FAT_EQUATION_INFO[fatEquation].citation}: {FAT_EQUATION_INFO[fatEquation].note}
          </p>
        </div>

        <p className="text-[12px] text-text-3">
          Sin pliegues se usa {NAVY_INFO.name} ({NAVY_INFO.citation}). Los rangos sanos de grasa son de{" "}
          {BODY_FAT_REFERENCE_INFO.citation}.
        </p>

        <div className="flex items-center gap-3 pt-1">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar fórmulas"}
          </Button>
          {status === "ok" && <span className="text-sm text-success">Guardado ✓</span>}
          {status === "error" && <span className="text-sm text-danger">{error}</span>}
        </div>
      </Card>
    </form>
  );
}
