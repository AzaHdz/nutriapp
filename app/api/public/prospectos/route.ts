import { prisma } from "@/lib/prisma";
import { LIMITS, ProspectInput } from "@/lib/prospects";

/** Public endpoint behind the form on a nutritionist's website.
 *
 *  POST /api/public/prospectos?llave=<public key>
 *
 *  The key is in the query so the CORS preflight, which has no body, can already
 *  be checked against that key's origins. */

async function resolveKey(request: Request) {
  const key = new URL(request.url).searchParams.get("llave");
  const origin = request.headers.get("origin");
  if (!key || !origin) return null;

  const formKey = await prisma.formKey.findUnique({
    where: { key },
    select: { userId: true, active: true, allowedOrigins: true, user: { select: { status: true } } },
  });
  if (!formKey?.active || formKey.user.status === "SUSPENDED") return null;
  if (!formKey.allowedOrigins.includes(origin)) return null;
  return { userId: formKey.userId, origin };
}

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "600",
  Vary: "Origin",
});

export async function OPTIONS(request: Request) {
  const site = await resolveKey(request);
  if (!site) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: corsHeaders(site.origin) });
}

export async function POST(request: Request) {
  const site = await resolveKey(request);
  if (!site) return Response.json({ ok: false, error: "Formulario no autorizado." }, { status: 403 });
  const { userId } = site;
  const reply = (body: object, status = 200) =>
    Response.json(body, { status, headers: corsHeaders(site.origin) });

  const parsed = ProspectInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return reply({ ok: false, error: parsed.error.issues[0]?.message ?? "Revisa tus datos." }, 400);
  }
  const d = parsed.data;

  // Honeypot filled in: look successful, store nothing.
  if (d.website) return reply({ ok: true, menuUrl: null });

  // On Vercel the platform sets this header; clients can't forge it.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
  const now = new Date();
  const since = new Date(now.getTime() - LIMITS.windowMs);
  const [ipHits, numberHits] = await Promise.all([
    prisma.formHit.count({ where: { ip, createdAt: { gte: since } } }),
    prisma.formHit.count({ where: { whatsapp: d.whatsapp, createdAt: { gte: since } } }),
  ]);
  if (ipHits >= LIMITS.perIp || numberHits >= LIMITS.perWhatsapp) {
    return reply({ ok: false, error: "Hubo muchos intentos seguidos. Espera unos minutos." }, 429);
  }

  const referredBy = d.channel === "REFERRAL" ? d.referredBy || null : null;
  const consent = { consentAt: now, consentText: d.consentText, consentIp: ip };

  const [, menu] = await Promise.all([
    prisma.prospect.upsert({
      where: { userId_whatsapp: { userId, whatsapp: d.whatsapp } },
      create: {
        userId,
        name: d.name,
        whatsapp: d.whatsapp,
        email: d.email || null,
        channel: d.channel,
        referredBy,
        ...consent,
        lastDownloadAt: now,
      },
      // Coming back never resets the status, the name or the original channel.
      update: { lastDownloadAt: now, ...consent, ...(d.email ? { email: d.email } : {}) },
    }),
    prisma.weeklyMenu.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { url: true },
    }),
    prisma.formHit.create({ data: { ip, whatsapp: d.whatsapp } }),
    prisma.formHit.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 24 * 3600_000) } } }),
  ]);

  return reply({ ok: true, menuUrl: menu?.url ?? null });
}
