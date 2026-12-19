/**
 * Body fat %, calculated in code from measurements (never by the AI).
 *
 * - Online consultations: US Navy circumference method (Hodgdon & Beckett, 1984),
 *   metric version: neck, waist, height (+ hip in women).
 * - In-person consultations: Durnin & Womersley (1974) body density from four
 *   skinfolds (biceps, triceps, subscapular, suprailiac), converted to % fat with
 *   Siri (1961, default) or Brozek (1963), as the nutritionist picks.
 * - Reference ranges: Gallagher et al. 2000, "Healthy percentage body fat ranges",
 *   Am J Clin Nutr 72:694–701 (adults 20–79, by sex and age group).
 *
 * OTHER gender uses the average of the male and female results, the same
 * convention as bmrMifflin in lib/calculations.ts.
 */

import type { Gender } from "@prisma/client";
import { DEFAULT_FAT_EQUATION, type BodyFatMethodId, type FatEquation } from "@/lib/formulas";

export type BodyFatMethod = BodyFatMethodId;

export const BODY_FAT_METHOD_LABELS: Record<BodyFatMethod, string> = {
  manual: "capturado",
  skinfolds: "pliegues",
  navy: "Navy",
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Plausible output only: a formula fed odd numbers can return 2% or 80%. */
const plausible = (pct: number) => (Number.isFinite(pct) && pct >= 2 && pct <= 70 ? round1(pct) : null);

function byGender(gender: Gender, male: () => number | null, female: () => number | null): number | null {
  if (gender === "MALE") return male();
  if (gender === "FEMALE") return female();
  const m = male();
  const f = female();
  return m != null && f != null ? (m + f) / 2 : null;
}

// ─── US Navy ──────────────────────────────────────────────────────────────────

export function navyBodyFat(p: {
  gender: Gender;
  heightCm: number;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
}): number | null {
  const { heightCm: h, neckCm: neck, waistCm: waist, hipCm: hip } = p;
  if (!h || !neck || !waist) return null;

  const male = () => {
    const x = waist - neck;
    if (x <= 0) return null;
    return 495 / (1.0324 - 0.19077 * Math.log10(x) + 0.15456 * Math.log10(h)) - 450;
  };
  const female = () => {
    if (!hip) return null;
    const x = waist + hip - neck;
    if (x <= 0) return null;
    return 495 / (1.29579 - 0.35004 * Math.log10(x) + 0.221 * Math.log10(h)) - 450;
  };

  const pct = byGender(p.gender, male, female);
  return pct == null ? null : plausible(pct);
}

// ─── Durnin-Womersley + Siri ──────────────────────────────────────────────────

/** Density = c − m·log10(Σ4 skinfolds in mm), by sex and age group. */
const DW_COEFFICIENTS: Record<"MALE" | "FEMALE", { maxAge: number; c: number; m: number }[]> = {
  MALE: [
    { maxAge: 19, c: 1.162, m: 0.063 },
    { maxAge: 29, c: 1.1631, m: 0.0632 },
    { maxAge: 39, c: 1.1422, m: 0.0544 },
    { maxAge: 49, c: 1.162, m: 0.07 },
    { maxAge: Infinity, c: 1.1715, m: 0.0779 },
  ],
  FEMALE: [
    { maxAge: 19, c: 1.1549, m: 0.0678 },
    { maxAge: 29, c: 1.1599, m: 0.0717 },
    { maxAge: 39, c: 1.1423, m: 0.0632 },
    { maxAge: 49, c: 1.1333, m: 0.0612 },
    { maxAge: Infinity, c: 1.1339, m: 0.0645 },
  ],
};

export type Skinfolds = {
  biceps?: number | null;
  triceps?: number | null;
  subscapular?: number | null;
  suprailiac?: number | null;
};

/** How many of the four skinfolds are filled in. */
export function skinfoldCount(s: Skinfolds): number {
  return [s.biceps, s.triceps, s.subscapular, s.suprailiac].filter((v) => v != null && v > 0).length;
}

/** Density → % fat. */
export function densityToFatPct(density: number, equation: FatEquation): number {
  return equation === "brozek" ? 457 / density - 414.2 : 495 / density - 450;
}

/** Body density (g/cm³) from the four skinfolds, Durnin-Womersley. */
export function durninWomersleyDensity(p: { gender: Gender; age: number } & Skinfolds): number | null {
  if (skinfoldCount(p) < 4) return null;
  const sum = p.biceps! + p.triceps! + p.subscapular! + p.suprailiac!;
  const forSex = (sex: "MALE" | "FEMALE") => () => {
    const { c, m } = DW_COEFFICIENTS[sex].find((g) => p.age <= g.maxAge)!;
    return c - m * Math.log10(sum);
  };
  return byGender(p.gender, forSex("MALE"), forSex("FEMALE"));
}

export function durninWomersleyBodyFat(
  p: { gender: Gender; age: number; equation?: FatEquation } & Skinfolds
): number | null {
  const density = durninWomersleyDensity(p);
  return density == null ? null : plausible(densityToFatPct(density, p.equation ?? DEFAULT_FAT_EQUATION));
}

// ─── Which value counts ───────────────────────────────────────────────────────

/**
 * The body fat % of a consultation and where it comes from. Priority: a value the
 * nutritionist typed (e.g. bioimpedance) > four skinfolds > Navy.
 * Used by the form (live) and by the server (what gets saved).
 */
export function resolveBodyFat(p: {
  gender: Gender;
  age: number;
  heightCm: number;
  manualPct?: number | null;
  neckCm?: number | null;
  waistCm?: number | null;
  hipCm?: number | null;
  skinfolds: Skinfolds;
  /** Density → % equation for skinfolds; Navy and typed values don't use it. */
  fatEquation?: FatEquation;
}): { pct: number; method: BodyFatMethod; density?: number; fatEquation?: FatEquation } | null {
  if (p.manualPct != null && p.manualPct > 0) return { pct: round1(p.manualPct), method: "manual" };
  const equation = p.fatEquation ?? DEFAULT_FAT_EQUATION;
  const density = durninWomersleyDensity({ gender: p.gender, age: p.age, ...p.skinfolds });
  const dw = density == null ? null : plausible(densityToFatPct(density, equation));
  if (dw != null && density != null) return { pct: dw, method: "skinfolds", density, fatEquation: equation };
  const navy = navyBodyFat(p);
  if (navy != null) return { pct: navy, method: "navy" };
  return null;
}

// ─── Reference ranges (Gallagher et al. 2000) ────────────────────────────────

/** Upper limits of each band: [bajo <, saludable ≤, alto ≤]; above the last = muy alto. */
const GALLAGHER: Record<"MALE" | "FEMALE", { group: string; maxAge: number; limits: [number, number, number] }[]> = {
  FEMALE: [
    { group: "20–39 años", maxAge: 39, limits: [21, 33, 39] },
    { group: "40–59 años", maxAge: 59, limits: [23, 34, 40] },
    { group: "60–79 años", maxAge: Infinity, limits: [24, 36, 42] },
  ],
  MALE: [
    { group: "20–39 años", maxAge: 39, limits: [8, 20, 25] },
    { group: "40–59 años", maxAge: 59, limits: [11, 22, 28] },
    { group: "60–79 años", maxAge: Infinity, limits: [13, 25, 30] },
  ],
};

export type BodyFatReference = {
  group: string;
  /** Outside 20–79 years, or gender OTHER: the bands are an approximation. */
  approximate: boolean;
  bands: { label: string; range: "in" | "out" | "critical"; text: string }[];
  /** Upper limits of Bajo, Saludable and Alto, in %. */
  limits: [number, number, number];
};

export function bodyFatReference(age: number, gender: Gender): BodyFatReference {
  const pick = (sex: "MALE" | "FEMALE") => GALLAGHER[sex].find((g) => age <= g.maxAge)!;
  let group: string;
  let limits: [number, number, number];
  if (gender === "OTHER") {
    const m = pick("MALE");
    const f = pick("FEMALE");
    group = m.group;
    limits = [0, 1, 2].map((i) => Math.round((m.limits[i] + f.limits[i]) / 2)) as [number, number, number];
  } else {
    ({ group, limits } = pick(gender));
  }
  const [low, healthy, high] = limits;
  return {
    group,
    approximate: age < 20 || age > 79 || gender === "OTHER",
    limits,
    bands: [
      { label: "Bajo", range: "out", text: `< ${low}%` },
      { label: "Saludable", range: "in", text: `${low}–${healthy}%` },
      { label: "Alto", range: "out", text: `${healthy}–${high}%` },
      { label: "Muy alto", range: "critical", text: `> ${high}%` },
    ],
  };
}

/** Classifies a body fat % against the reference for the patient's age and sex. */
export function classifyBodyFat(
  pct: number,
  age: number,
  gender: Gender
): { label: string; range: "in" | "out" | "critical"; reference: BodyFatReference } {
  const reference = bodyFatReference(age, gender);
  const [low, healthyMax, highMax] = reference.limits;
  const i = pct < low ? 0 : pct <= healthyMax ? 1 : pct <= highMax ? 2 : 3;
  const band = reference.bands[i];
  return { label: band.label, range: band.range, reference };
}
