import { MealPlan } from "@/lib/ai/planSchema";
import type { PlanInput } from "@/lib/ai/types";

/** Per-meal kcal of a real plan (average of its options), so the example's
 *  target.meals matches what the example plan actually delivers. */
function mealsOf(plan: MealPlan) {
  return plan.meals.map((m) => ({
    name: m.name,
    kcal: Math.round(m.options.reduce((s, o) => s + o.approxKcal, 0) / m.options.length),
  }));
}

const fatLossStart = MealPlan.parse(fatLossStartPlan);
const strengthRecomposition = MealPlan.parse(strengthRecompositionPlan);
import fatLossStartPlan from "./plan-fat-loss-start.json";
import strengthRecompositionPlan from "./plan-strength-recomposition.json";

// Real plans from a practicing nutritionist, digitized and anonymized.
// They are validated against the schema on import: if the schema changes and an
// example drifts, the build fails here instead of silently degrading the prompt.
export type PlanExample = { input: PlanInput; plan: MealPlan };

export const EXAMPLES: PlanExample[] = [
  {
    // Fictional patient representative of the original plan (starting out, fat loss)
    input: {
      ageYears: 31,
      gender: "MALE",
      weightKg: 79,
      heightCm: 176,
      measurements: { waistCm: 87, hipCm: 99, armCm: 36, bodyFatPct: 21.5 },
      goals:
        "Pérdida de grasa corporal conservando masa muscular. Por indicación médica solo puede hacer ejercicio aeróbico por ahora.",
      restrictions: "Sin restricciones declaradas",
      target: {
        dailyKcalTarget: 2500,
        mealsCount: 5,
        macros: { protein_g: 187, carbs_g: 281, fat_g: 69 },
        meals: mealsOf(fatLossStart),
      },
    },
    plan: fatLossStart,
  },
  {
    // Fictional patient representative of the original plan (strength, recomposition)
    input: {
      ageYears: 31,
      gender: "MALE",
      weightKg: 80,
      heightCm: 176,
      measurements: { waistCm: 84, hipCm: 99, armCm: 37, bodyFatPct: 17 },
      goals:
        "Recomposición corporal: ganar masa muscular manteniendo el porcentaje de grasa. Entrena fuerza 5 veces por semana, rutina vespertina.",
      restrictions: "Sin restricciones declaradas",
      target: {
        dailyKcalTarget: 2750,
        mealsCount: 5,
        macros: { protein_g: 206, carbs_g: 275, fat_g: 92 },
        // Training plan: the nutritionist moved a snack to after the workout
        meals: mealsOf(strengthRecomposition),
      },
    },
    plan: strengthRecomposition,
  },
];
