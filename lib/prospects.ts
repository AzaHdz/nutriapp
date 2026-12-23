/** Prospects: labels, the public form's contract and the CSV export. */

import type { ProspectChannel, ProspectStatus } from "@prisma/client";
import { z } from "zod";
import { normalizeMxPhone } from "@/lib/whatsapp/link";
import type { Tone } from "@/components/ui/Badge";

export const CHANNELS = [
  "INSTAGRAM",
  "FACEBOOK",
  "TIKTOK",
  "WHATSAPP",
  "GOOGLE",
  "REFERRAL",
  "OTHER",
] as const satisfies readonly ProspectChannel[];

export const CHANNEL_LABELS: Record<ProspectChannel, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  TIKTOK: "TikTok",
  WHATSAPP: "WhatsApp",
  GOOGLE: "Google",
  REFERRAL: "Recomendación",
  OTHER: "Otro",
};

export const STATUSES = ["NEW", "CONTACTED", "BOOKED", "PATIENT"] as const satisfies readonly ProspectStatus[];

export const STATUS_LABELS: Record<ProspectStatus, string> = {
  NEW: "Nuevo",
  CONTACTED: "Contactado",
  BOOKED: "Agendó",
  PATIENT: "Paciente",
};

export const STATUS_TONES: Record<ProspectStatus, Tone> = {
  NEW: "info",
  CONTACTED: "warning",
  BOOKED: "primary",
  PATIENT: "success",
};

/** What the website posts. `website` is the honeypot: people never see it. */
export const ProspectInput = z.object({
  name: z.string("Escribe tu nombre.").trim().min(2, "Escribe tu nombre.").max(120, "El nombre es demasiado largo."),
  whatsapp: z.string("Escribe un WhatsApp de 10 dígitos.").max(30, "Escribe un WhatsApp de 10 dígitos.").transform((raw, ctx) => {
    const e164 = normalizeMxPhone(raw);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Escribe un WhatsApp de 10 dígitos." });
      return z.NEVER;
    }
    return e164;
  }),
  email: z.union([z.literal(""), z.email("Revisa tu correo.").max(200)]).optional(),
  channel: z.enum(CHANNELS, "Elige cómo me conociste."),
  referredBy: z.string().trim().max(120).optional(),
  consent: z.literal(true, "Falta aceptar el aviso de privacidad."),
  consentText: z.string("Falta aceptar el aviso de privacidad.").trim().min(20, "Falta aceptar el aviso de privacidad.").max(1000, "Revisa tus datos."),
  website: z.string().max(200).optional(),
}, "Revisa tus datos.");

/** Many phones share one IP on Mexican carriers, so the IP limit is loose and the
 *  per-number limit is the strict one. */
export const LIMITS = { windowMs: 10 * 60_000, perIp: 30, perWhatsapp: 5 };

/** One CSV cell. Names come from a public form, so anything a spreadsheet would
 *  run as a formula is neutralized with a leading apostrophe. */
export function csvCell(value: string | null | undefined): string {
  let v = value ?? "";
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

/** "https://aridaisuaval.com.mx" from whatever the admin typed, or null. */
export function normalizeOrigin(raw: string): string | null {
  try {
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : null;
  } catch {
    return null;
  }
}
