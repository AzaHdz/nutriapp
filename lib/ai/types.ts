import type { MealPlan } from "@/lib/ai/planSchema";

export type PlanInput = {
  // Clinical data only — NEVER the patient's name/email/phone (data minimization)
  ageYears: number;
  gender: "FEMALE" | "MALE" | "OTHER";
  weightKg: number;
  heightCm: number;
  measurements: {
    waistCm?: number | null;
    hipCm?: number | null;
    armCm?: number | null;
    neckCm?: number | null;
    bodyFatPct?: number | null;
  };
  diagnosis?: string;
  results?: string;
  goals: string;
  restrictions: string;
  // Energy fixed by the nutritionist in the pre-step; the model must not change it
  target: {
    dailyKcalTarget: number;
    mealsCount: number;
    macros: { protein_g: number; carbs_g: number; fat_g: number };
    // Meal names in order with the kcal each one should carry (sum = dailyKcalTarget)
    meals: { name: string; kcal: number }[];
  };
};

export type PlanOptions = {
  // The nutritionist's style preferences (User.promptStyle). Injected into the
  // user turn of the prompt, delimited as data.
  nutritionistStyle?: string | null;
};

export type PlanResult = {
  plan: MealPlan;
  promptVersion: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
};
