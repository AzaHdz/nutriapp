/** Avatar initials: first letter of the first and last words. */
export function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

/** Short es-MX date: "02 jul 2026". */
export function formatShortDate(d: Date): string {
  return d.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Long es-MX date: "viernes 17 de julio de 2026". */
export function formatLongDate(d: Date): string {
  return d.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Spanish labels for the Gender enum, lowercase to fit inside a sentence. */
export const GENDER_LABELS = {
  FEMALE: "femenino",
  MALE: "masculino",
  OTHER: "otro",
} as const;

/** Keeps only what a number can hold: digits and, unless `decimals` is 0, a single
 *  decimal point. A comma counts as the point (MX keyboards). "80kg" → "80",
 *  "79,5 kg" → "79.5", "1.2.3" → "1.23". */
export function sanitizeDecimal(raw: string, decimals?: number): string {
  const s = raw.replace(/,/g, ".").replace(/[^\d.]/g, "");
  if (decimals === 0) return s.replace(/\./g, "");
  const dot = s.indexOf(".");
  if (dot === -1) return s;
  let frac = s.slice(dot + 1).replace(/\./g, "");
  if (decimals !== undefined) frac = frac.slice(0, decimals);
  return `${s.slice(0, dot)}.${frac}`;
}

/** Keeps only the characters people type in a phone: digits, spaces, + ( ) -. */
export function sanitizePhone(raw: string): string {
  return raw.replace(/[^\d\s+()-]/g, "");
}
