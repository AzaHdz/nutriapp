import { z } from "zod";
import { ACTIVITY_FACTORS, type ActivityLevel } from "@/lib/calculations";
import { DEFAULT_MACRO_PCT } from "@/lib/macros";
import { BMR_FORMULAS, DEFAULT_BMR_FORMULA } from "@/lib/formulas";

/** What the nutritionist picks before generating a plan (the "paso previo").
 *  Validated on the client for feedback and again on the server. Stored in
 *  Consultation.planSettings so a regeneration starts from the same values. */

const pct = (label: string) =>
  z.number().min(5, `${label}: mínimo 5%`).max(80, `${label}: máximo 80%`);

export const PlanSettings = z
  .object({
    formula: z.enum(BMR_FORMULAS),
    activity: z.enum(Object.keys(ACTIVITY_FACTORS) as [ActivityLevel, ...ActivityLevel[]]),
    kcalTarget: z
      .number()
      .int()
      .min(800, "Las kcal objetivo deben estar entre 800 y 6000")
      .max(6000, "Las kcal objetivo deben estar entre 800 y 6000"),
    mealsCount: z
      .number()
      .int()
      .min(3, "Elige de 3 a 7 tiempos de comida")
      .max(7, "Elige de 3 a 7 tiempos de comida"),
    macroPct: z.object({
      protein: pct("Proteínas"),
      carbs: pct("Carbohidratos"),
      fat: pct("Grasas"),
    }),
  })
  .refine(
    (s) => Math.abs(s.macroPct.protein + s.macroPct.carbs + s.macroPct.fat - 100) <= 1,
    { message: "Los macros deben sumar 100%", path: ["macroPct"] }
  );

export type PlanSettings = z.infer<typeof PlanSettings>;

export const DEFAULT_PLAN_SETTINGS: Omit<PlanSettings, "kcalTarget"> = {
  formula: DEFAULT_BMR_FORMULA,
  activity: "sedentary",
  mealsCount: 5,
  macroPct: DEFAULT_MACRO_PCT,
};
