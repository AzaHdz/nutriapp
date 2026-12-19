"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { generatePlan } from "@/lib/ai/generatePlan";
import { MealPlan } from "@/lib/ai/planSchema";
import { ageInYears, validatePlan } from "@/lib/calculations";
import { BRAND } from "@/lib/brand";
import { PlanSettings } from "@/lib/planSettings";
import { resolveBodyFat } from "@/lib/bodyFat";
import { DEFAULT_FAT_EQUATION, FAT_EQUATIONS } from "@/lib/formulas";
import { defaultMealNames, mealKcalTargets, splitToGrams } from "@/lib/macros";
import {
  TIER_LIMITS,
  MAX_GENERATIONS_PER_CONSULTATION,
  consultationsUsedThisMonth,
} from "@/lib/limits";

/** A measurement typed in the form: only the number ("80", "79,5"), within a plausible
 *  range. The field already blocks letters; this covers anything that bypasses it. */
function measure(label: string, unit: string, min: number, max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" ? v.trim().replace(",", ".") : v),
    z.coerce
      .number({ error: `${label}: escribe solo el número, sin unidades` })
      .min(min, `${label} debe estar entre ${min} y ${max} ${unit}`)
      .max(max, `${label} debe estar entre ${min} y ${max} ${unit}`)
  );
}

/** Same as measure, but an empty field means "not measured". */
function optionalMeasure(label: string, unit: string, min: number, max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    measure(label, unit, min, max).optional()
  );
}

const optionalText = z.string().max(2000, "Máximo 2000 caracteres").optional();

const ConsultationInput = z.object({
  patientId: z.string().min(1),
  weight: measure("El peso", "kg", 1, 400),
  height: measure("La altura", "cm", 30, 250),
  waist: optionalMeasure("La cintura", "cm", 5, 250),
  hip: optionalMeasure("La cadera", "cm", 5, 250),
  arm: optionalMeasure("El brazo", "cm", 5, 250),
  bodyFatPct: optionalMeasure("El % de grasa", "%", 1, 70),
  neck: optionalMeasure("El cuello", "cm", 20, 70),
  skinfoldBiceps: optionalMeasure("El pliegue bicipital", "mm", 2, 80),
  skinfoldTriceps: optionalMeasure("El pliegue tricipital", "mm", 2, 80),
  skinfoldSubscapular: optionalMeasure("El pliegue subescapular", "mm", 2, 80),
  skinfoldSuprailiac: optionalMeasure("El pliegue suprailiaco", "mm", 2, 80),
  fatEquation: z.enum(FAT_EQUATIONS).optional().catch(DEFAULT_FAT_EQUATION),
  diagnosis: optionalText,
  results: optionalText,
  goals: z.string().trim().min(3, "Describe los objetivos").max(2000, "Máximo 2000 caracteres"),
  restrictions: z.string().default(""),
});

export async function createConsultation(formData: FormData) {
  const { userId, tier } = await requireUser();

  // Monthly tier quota; generatePlanAction applies its own caps.
  // Errors are returned as values (not thrown) so the form can show them;
  // a throw in production is masked as a generic 500.
  const limit = TIER_LIMITS[tier].consultationsPerMonth;
  if (limit !== null) {
    const used = await consultationsUsedThisMonth(userId);
    if (used >= limit) {
      return {
        ok: false as const,
        error: `Alcanzaste el límite de ${limit} consultas de tu plan ${TIER_LIMITS[tier].name} este mes. El límite se reinicia el día 1; para ampliarlo, contacta al administrador de ${BRAND.name}.`,
      };
    }
  }

  const parsed = ConsultationInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues.map((i) => i.message).join(", "),
    };
  }
  const d = parsed.data;

  // Make sure the patient belongs to this nutritionist
  const patient = await prisma.patient.findFirst({
    where: { id: d.patientId, userId },
    select: { id: true, birthDate: true, gender: true },
  });
  if (!patient) return { ok: false as const, error: "Paciente no encontrado" };

  // Recalculated here from the measurements: the form shows the same number,
  // but what gets saved never depends on the client's arithmetic.
  const bodyFat = resolveBodyFat({
    gender: patient.gender,
    age: ageInYears(patient.birthDate),
    heightCm: d.height,
    manualPct: d.bodyFatPct,
    neckCm: d.neck,
    waistCm: d.waist,
    hipCm: d.hip,
    skinfolds: {
      biceps: d.skinfoldBiceps,
      triceps: d.skinfoldTriceps,
      subscapular: d.skinfoldSubscapular,
      suprailiac: d.skinfoldSuprailiac,
    },
    fatEquation: d.fatEquation ?? DEFAULT_FAT_EQUATION,
  });

  const consultation = await prisma.consultation.create({
    data: {
      userId,
      patientId: d.patientId,
      weight: d.weight,
      height: d.height,
      waist: d.waist ?? null,
      hip: d.hip ?? null,
      arm: d.arm ?? null,
      neck: d.neck ?? null,
      skinfoldBiceps: d.skinfoldBiceps ?? null,
      skinfoldTriceps: d.skinfoldTriceps ?? null,
      skinfoldSubscapular: d.skinfoldSubscapular ?? null,
      skinfoldSuprailiac: d.skinfoldSuprailiac ?? null,
      bodyFatPct: bodyFat?.pct ?? null,
      bodyFatMethod: bodyFat?.method ?? null,
      fatEquation: bodyFat?.method === "skinfolds" ? (bodyFat.fatEquation ?? null) : null,
      diagnosis: d.diagnosis?.trim() || null,
      results: d.results?.trim() || null,
      goals: d.goals,
      restrictions: d.restrictions || "Sin restricciones declaradas",
    },
  });

  redirect(`/consultas/${consultation.id}`);
}

export async function generatePlanAction(consultationId: string, rawSettings: unknown) {
  const { userId, tier } = await requireUser();

  const parsedSettings = PlanSettings.safeParse(rawSettings);
  if (!parsedSettings.success) {
    return {
      ok: false as const,
      error: parsedSettings.error.issues.map((i) => i.message).join(", "),
    };
  }
  const settings = parsedSettings.data;
  const macros = splitToGrams(settings.kcalTarget, settings.macroPct);

  const consultation = await prisma.consultation.findFirst({
    where: { id: consultationId, userId },
    include: { patient: true, user: { select: { promptStyle: true } } },
  });
  if (!consultation) throw new Error("Consulta no encontrada");

  // Every AI call costs real tokens, so this is where the caps apply.
  if (consultation.generationCount >= MAX_GENERATIONS_PER_CONSULTATION) {
    return {
      ok: false as const,
      error: `Esta consulta ya usó sus ${MAX_GENERATIONS_PER_CONSULTATION} generaciones de plan. Ajusta el plan con el editor.`,
    };
  }
  // The first generation skips the monthly quota: it belongs to a consultation
  // that already passed that check when created (blocking it would leave the
  // month's last allowed consultation without a plan). Regenerating does count.
  const limit = TIER_LIMITS[tier].consultationsPerMonth;
  if (consultation.generationCount >= 1 && limit !== null) {
    const used = await consultationsUsedThisMonth(userId);
    if (used >= limit) {
      return {
        ok: false as const,
        error: `Alcanzaste el límite de ${limit} consultas de tu plan ${TIER_LIMITS[tier].name} este mes, así que regenerar planes queda pausado hasta el día 1. Puedes seguir editando el plan actual.`,
      };
    }
  }

  const result = await generatePlan(
    {
      ageYears: ageInYears(consultation.patient.birthDate),
      gender: consultation.patient.gender,
      weightKg: consultation.weight,
      heightCm: consultation.height,
      measurements: {
        waistCm: consultation.waist,
        hipCm: consultation.hip,
        armCm: consultation.arm,
        neckCm: consultation.neck,
        bodyFatPct: consultation.bodyFatPct,
      },
      // Only when written, so the model doesn't read an empty field as "no diagnosis"
      ...(consultation.diagnosis ? { diagnosis: consultation.diagnosis } : {}),
      ...(consultation.results ? { results: consultation.results } : {}),
      goals: consultation.goals,
      restrictions: consultation.restrictions,
      target: {
        dailyKcalTarget: settings.kcalTarget,
        mealsCount: settings.mealsCount,
        macros,
        meals: mealKcalTargets(defaultMealNames(settings.mealsCount), settings.kcalTarget),
      },
    },
    { nutritionistStyle: consultation.user.promptStyle }
  );

  // The nutritionist's numbers win over whatever the model wrote back (§3.5:
  // the LLM's arithmetic is never trusted). generatedPlan keeps the raw output.
  const plan = {
    ...result.plan,
    dailyKcalTarget: settings.kcalTarget,
    macros,
    warnings:
      result.plan.meals.length === settings.mealsCount
        ? result.plan.warnings
        : [
            ...result.plan.warnings,
            `Pediste ${settings.mealsCount} tiempos de comida y el borrador trae ${result.plan.meals.length}. Ajústalo en el editor.`,
          ],
  };

  await prisma.consultation.update({
    where: { id: consultation.id },
    data: {
      generatedPlan: result.plan,
      finalPlan: plan, // starting point for editing
      planSettings: settings,
      promptVersion: result.promptVersion,
      aiModel: result.model,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      generationCount: { increment: 1 },
      approvedAt: null, // regenerating invalidates any earlier approval
    },
  });

  revalidatePath(`/consultas/${consultationId}`);
  return { ok: true as const };
}

export async function saveFinalPlan(consultationId: string, planJson: string) {
  const { userId } = await requireUser();

  const parsed = MealPlan.safeParse(JSON.parse(planJson));
  if (!parsed.success) {
    throw new Error("El plan editado no tiene un formato válido: " +
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }

  const result = await prisma.consultation.updateMany({
    where: { id: consultationId, userId },
    data: { finalPlan: parsed.data, approvedAt: null },
  });
  if (result.count === 0) throw new Error("Consulta no encontrada");

  revalidatePath(`/consultas/${consultationId}`);
}

export async function approveConsultation(
  consultationId: string,
  opts?: { confirm?: boolean }
) {
  const { userId } = await requireUser();

  const consultation = await prisma.consultation.findFirst({
    where: { id: consultationId, userId },
    include: { patient: true },
  });
  if (!consultation) throw new Error("Consulta no encontrada");
  if (!consultation.finalPlan) throw new Error("No hay plan que aprobar");

  // Arithmetic validation in code before allowing approval (§3.5)
  const plan = MealPlan.parse(consultation.finalPlan);
  const warnings = validatePlan(plan, {
    weightKg: consultation.weight,
    heightCm: consultation.height,
    age: ageInYears(consultation.patient.birthDate),
    gender: consultation.patient.gender,
  });

  // With warnings, approving needs explicit confirmation: the nutritionist's
  // judgment can overrule the validator, but never by accident.
  if (warnings.length > 0 && !opts?.confirm) {
    return { approved: false as const, warnings };
  }

  await prisma.consultation.update({
    where: { id: consultation.id },
    data: { approvedAt: new Date() },
  });

  revalidatePath(`/consultas/${consultationId}`);
  return { approved: true as const, warnings };
}
