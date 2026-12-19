"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { normalizeMxPhone } from "@/lib/whatsapp/link";
import { BMR_FORMULAS, FAT_EQUATIONS } from "@/lib/formulas";

const ProfileInput = z.object({
  name: z.string().min(2, "El nombre es demasiado corto"),
  licenseNumber: z
    .string()
    .trim()
    .regex(/^\d{0,10}$/, "La cédula profesional lleva solo números (hasta 10)")
    .optional(),
  whatsapp: z.string().trim().max(30).optional(),
  logoUrl: z.string().url("La URL del logo no es válida").optional().or(z.literal("")),
  promptStyle: z.string().max(1500, "Máximo 1500 caracteres").optional().or(z.literal("")),
});

/** Updates the nutritionist's profile (the data in the PDF header). */
export async function updateProfile(formData: FormData) {
  const { userId } = await requireUser();

  const parsed = ProfileInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(", ") };
  }
  const d = parsed.data;

  // Stored as E.164 so the PDF can format it the same way every time
  const whatsapp = d.whatsapp ? normalizeMxPhone(d.whatsapp) : null;
  if (d.whatsapp && !whatsapp) {
    return { ok: false, error: "Número de WhatsApp no válido: escribe los 10 dígitos, p. ej. 33 1234 5678" };
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      name: d.name,
      licenseNumber: d.licenseNumber || null,
      whatsapp,
      logoUrl: d.logoUrl || null,
      promptStyle: d.promptStyle?.trim() || null,
    },
  });

  // Refreshes the sidebar name (layout) and the PDF data
  revalidatePath("/", "layout");
  return { ok: true as const };
}

const FormulaSettingsInput = z.object({
  defaultBmrFormula: z.enum(BMR_FORMULAS, "Elige una fórmula de gasto basal"),
  defaultFatEquation: z.enum(FAT_EQUATIONS, "Elige una ecuación de % de grasa"),
});

/** Saves the formulas new consultations and plans start from. */
export async function updateFormulaSettings(formData: FormData) {
  const { userId } = await requireUser();

  const parsed = FormulaSettingsInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues.map((i) => i.message).join(", ") };
  }

  await prisma.user.update({ where: { id: userId }, data: parsed.data });

  revalidatePath("/", "layout");
  return { ok: true as const };
}
