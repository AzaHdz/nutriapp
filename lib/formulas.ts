/**
 * Catalog of every formula Nuterly uses: the name shown to the nutritionist,
 * a short citation and one line on what it does. The UI, the "Cómo se calculó"
 * popovers and the PDF footer all read from here so the wording never drifts.
 */

export type FormulaInfo = { name: string; short: string; citation: string; note: string };

// ─── Basal metabolic rate ─────────────────────────────────────────────────────

export const BMR_FORMULAS = ["mifflin", "harris", "valencia", "fao"] as const;
export type BmrFormula = (typeof BMR_FORMULAS)[number];
export const DEFAULT_BMR_FORMULA: BmrFormula = "mifflin";

export const BMR_FORMULA_INFO: Record<BmrFormula, FormulaInfo> = {
  mifflin: {
    name: "Mifflin-St Jeor",
    short: "Mifflin",
    citation: "Mifflin et al., Am J Clin Nutr, 1990",
    note: "Peso, talla, edad y sexo. La más usada en adultos.",
  },
  harris: {
    name: "Harris-Benedict",
    short: "Harris-Benedict",
    citation: "Harris y Benedict 1919, revisada por Roza y Shizgal, 1984",
    note: "Peso, talla, edad y sexo.",
  },
  valencia: {
    name: "Valencia",
    short: "Valencia",
    citation: "Valencia et al. (ecuación para población mexicana)",
    note: "Peso, edad y sexo. Desarrollada en adultos mexicanos; solo para 18 años o más.",
  },
  fao: {
    name: "FAO/OMS",
    short: "FAO/OMS",
    citation: "FAO/OMS/UNU, 1985",
    note: "Peso, edad y sexo.",
  },
};

// ─── Body fat ─────────────────────────────────────────────────────────────────

/** Density (from skinfolds) → % fat. */
export const FAT_EQUATIONS = ["siri", "brozek"] as const;
export type FatEquation = (typeof FAT_EQUATIONS)[number];
export const DEFAULT_FAT_EQUATION: FatEquation = "siri";

export const FAT_EQUATION_INFO: Record<FatEquation, FormulaInfo> = {
  siri: {
    name: "Siri",
    short: "Siri",
    citation: "Siri, 1961",
    note: "% grasa = 495 / densidad − 450",
  },
  brozek: {
    name: "Brozek",
    short: "Brozek",
    citation: "Brozek et al., 1963",
    note: "% grasa = 457 / densidad − 414.2",
  },
};

export const isFatEquation = (v: unknown): v is FatEquation =>
  typeof v === "string" && (FAT_EQUATIONS as readonly string[]).includes(v);
export const isBmrFormula = (v: unknown): v is BmrFormula =>
  typeof v === "string" && (BMR_FORMULAS as readonly string[]).includes(v);

export const DENSITY_INFO: FormulaInfo = {
  name: "Durnin-Womersley",
  short: "DW",
  citation: "Durnin y Womersley, Br J Nutr, 1974",
  note: "Densidad corporal con 4 pliegues (bicipital, tricipital, subescapular y suprailiaco), por sexo y edad.",
};

export const NAVY_INFO: FormulaInfo = {
  name: "Marina de EE. UU. (Navy)",
  short: "Navy",
  citation: "Hodgdon y Beckett, 1984",
  note: "Cuello, cintura y talla; en mujeres también cadera. Para consultas en línea, sin plicómetro.",
};

export const BODY_FAT_REFERENCE_INFO: FormulaInfo = {
  name: "Gallagher",
  short: "Gallagher",
  citation: "Gallagher et al., Am J Clin Nutr, 2000",
  note: "Rangos sanos de % de grasa por sexo y edad (20 a 79 años).",
};

export const BMI_INFO: FormulaInfo = {
  name: "IMC",
  short: "IMC",
  citation: "Clasificación de la OMS",
  note: "Peso / talla². Bajo < 18.5 · normal < 25 · sobrepeso < 30 · obesidad ≥ 30.",
};

// ─── The nutritionist's defaults ──────────────────────────────────────────────

export type FormulaDefaults = { bmrFormula: BmrFormula; fatEquation: FatEquation };

/** Reads User.defaultBmrFormula / defaultFatEquation, falling back to Mifflin and Siri. */
export function formulaDefaults(user: {
  defaultBmrFormula?: string | null;
  defaultFatEquation?: string | null;
} | null): FormulaDefaults {
  const bmr = user?.defaultBmrFormula;
  const fat = user?.defaultFatEquation;
  return {
    bmrFormula: isBmrFormula(bmr) ? bmr : DEFAULT_BMR_FORMULA,
    fatEquation: isFatEquation(fat) ? fat : DEFAULT_FAT_EQUATION,
  };
}

// ─── "Cómo se calculó" ────────────────────────────────────────────────────────

export type Explanation = {
  title: string;
  citation?: string;
  note?: string;
  steps: { label: string; value: string }[];
};

const num = (n: number, d = 1) => n.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });

export type BodyFatMethodId = "manual" | "skinfolds" | "navy";

/** Short label for a saved result: "pliegues · DW + Siri", "Navy", "capturado". */
export function bodyFatMethodLabel(method: BodyFatMethodId, fatEquation?: FatEquation | null): string {
  if (method === "skinfolds") return `pliegues · DW + ${FAT_EQUATION_INFO[fatEquation ?? DEFAULT_FAT_EQUATION].name}`;
  if (method === "navy") return "Navy";
  return "capturado";
}

export function explainBodyFat(p: {
  method: BodyFatMethodId;
  pct: number;
  fatEquation?: FatEquation | null;
  density?: number | null;
  skinfoldSum?: number | null;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  heightCm?: number | null;
}): Explanation {
  if (p.method === "skinfolds") {
    const eq = FAT_EQUATION_INFO[p.fatEquation ?? DEFAULT_FAT_EQUATION];
    return {
      title: `${DENSITY_INFO.name} + ${eq.name}`,
      citation: `${DENSITY_INFO.citation} · ${eq.citation}`,
      note: eq.note,
      steps: [
        ...(p.skinfoldSum != null ? [{ label: "Σ 4 pliegues", value: `${num(p.skinfoldSum)} mm` }] : []),
        ...(p.density != null ? [{ label: "Densidad", value: num(p.density, 4) }] : []),
        { label: `% grasa (${eq.name})`, value: `${num(p.pct)} %` },
      ],
    };
  }
  if (p.method === "navy") {
    return {
      title: NAVY_INFO.name,
      citation: NAVY_INFO.citation,
      note: NAVY_INFO.note,
      steps: [
        ...(p.neckCm != null ? [{ label: "Cuello", value: `${num(p.neckCm)} cm` }] : []),
        ...(p.waistCm != null ? [{ label: "Cintura", value: `${num(p.waistCm)} cm` }] : []),
        ...(p.hipCm != null ? [{ label: "Cadera", value: `${num(p.hipCm)} cm` }] : []),
        ...(p.heightCm != null ? [{ label: "Talla", value: `${num(p.heightCm)} cm` }] : []),
        { label: "% grasa", value: `${num(p.pct)} %` },
      ],
    };
  }
  return {
    title: "Capturado por el nutriólogo",
    note: "Valor escrito a mano (por ejemplo, de bioimpedancia); no se recalcula.",
    steps: [{ label: "% grasa", value: `${num(p.pct)} %` }],
  };
}

export function explainEnergy(p: {
  formula: BmrFormula;
  weightKg: number;
  heightCm: number;
  age: number;
  bmr: number | null;
  activityLabel: string;
  activityFactor: number;
  tee: number | null;
}): Explanation {
  const info = BMR_FORMULA_INFO[p.formula];
  const usesHeight = p.formula === "mifflin" || p.formula === "harris";
  return {
    title: `${info.name} × factor de actividad`,
    citation: info.citation,
    note: info.note,
    steps: [
      { label: "Peso", value: `${num(p.weightKg)} kg` },
      ...(usesHeight ? [{ label: "Talla", value: `${num(p.heightCm)} cm` }] : []),
      { label: "Edad", value: `${p.age} años` },
      { label: "TMB", value: p.bmr != null ? `${Math.round(p.bmr).toLocaleString("es-MX")} kcal` : "—" },
      { label: p.activityLabel, value: `× ${p.activityFactor}` },
      { label: "GET", value: p.tee != null ? `${p.tee.toLocaleString("es-MX")} kcal` : "—" },
    ],
  };
}
