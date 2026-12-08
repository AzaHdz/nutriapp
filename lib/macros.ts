/** Macro arithmetic shared by the plan pre-step and the editor.
 *  The plan stores grams; percentages are always relative to a kcal figure. */

export type Macro = "protein" | "carbs" | "fat";

export const MACROS: Macro[] = ["protein", "carbs", "fat"];

export const KCAL_PER_GRAM: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };

export const MACRO_LABELS: Record<Macro, string> = {
  protein: "Proteínas",
  carbs: "Carbohidratos",
  fat: "Grasas",
};

export type MacroSplit = Record<Macro, number>;

export const DEFAULT_MACRO_PCT: MacroSplit = { protein: 25, carbs: 50, fat: 25 };

/** Grams of a macro that supply `pct`% of `kcal`. Rounded to whole grams. */
export function pctToGrams(kcal: number, pct: number, macro: Macro): number {
  return Math.round((kcal * pct) / 100 / KCAL_PER_GRAM[macro]);
}

/** Share of `kcal` that `grams` of a macro supply, in % (one decimal). */
export function gramsToPct(kcal: number, grams: number, macro: Macro): number {
  if (kcal <= 0) return 0;
  return Math.round(((grams * KCAL_PER_GRAM[macro]) / kcal) * 1000) / 10;
}

export function splitToGrams(kcal: number, pct: MacroSplit) {
  return {
    protein_g: pctToGrams(kcal, pct.protein, "protein"),
    carbs_g: pctToGrams(kcal, pct.carbs, "carbs"),
    fat_g: pctToGrams(kcal, pct.fat, "fat"),
  };
}

/** Usual Mexican meal names for 3–7 meals a day. Only a hint for the AI and a
 *  starting point: the nutritionist renames them in the editor. */
export function defaultMealNames(count: number): string[] {
  const byCount: Record<number, string[]> = {
    3: ["Desayuno", "Comida", "Cena"],
    4: ["Desayuno", "Comida", "Colación vespertina", "Cena"],
    5: ["Desayuno", "Colación matutina", "Comida", "Colación vespertina", "Cena"],
    6: ["Desayuno", "Colación matutina", "Comida", "Colación vespertina", "Cena", "Colación nocturna"],
    7: [
      "Desayuno",
      "Colación matutina",
      "Comida",
      "Colación vespertina",
      "Pre-entreno",
      "Cena",
      "Colación nocturna",
    ],
  };
  return byCount[count] ?? byCount[5];
}

/** Relative weight of each meal when splitting the day's kcal: main meals carry
 *  more than snacks (comida the most). Unknown names count as a snack. */
function mealWeight(name: string): number {
  const n = name.toLowerCase();
  if (n.startsWith("comida")) return 3.5;
  if (n.startsWith("desayuno") || n.startsWith("cena")) return 2.75;
  return 1.25; // colaciones, pre/post-entreno
}

/** Kcal per meal so that one option from each adds up exactly to `kcal`.
 *  Calculated in code (the model was missing the daily total by 11–17%). */
export function mealKcalTargets(names: string[], kcal: number): { name: string; kcal: number }[] {
  const total = names.reduce((s, n) => s + mealWeight(n), 0);
  const out = names.map((name) => ({ name, kcal: Math.round((kcal * mealWeight(name)) / total / 10) * 10 }));
  // Rounding leftovers go to the largest meal so the sum is exact
  const diff = kcal - out.reduce((s, m) => s + m.kcal, 0);
  const largest = out.reduce((a, b) => (b.kcal > a.kcal ? b : a));
  largest.kcal += diff;
  return out;
}
