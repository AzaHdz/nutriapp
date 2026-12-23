import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { dayKey, timeInZone, todayKey } from "@/lib/dates";
import { CHANNEL_LABELS, STATUS_LABELS, csvCell } from "@/lib/prospects";
import { formatMxPhone } from "@/lib/whatsapp/link";

/** Every prospect with every column, as a CSV that Excel opens directly. */
export async function GET() {
  const { userId } = await requireUser();
  const prospects = await prisma.prospect.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });

  const when = (d: Date) => `${dayKey(d)} ${timeInZone(d)}`;
  const rows = [
    [
      "Nombre", "WhatsApp", "Correo", "Canal", "Quién recomendó", "Estado", "Registro",
      "Última descarga", "Aceptó el", "Texto aceptado", "IP",
    ],
    ...prospects.map((p) => [
      p.name,
      formatMxPhone(p.whatsapp),
      p.email,
      CHANNEL_LABELS[p.channel],
      p.referredBy,
      STATUS_LABELS[p.status],
      when(p.createdAt),
      when(p.lastDownloadAt),
      when(p.consentAt),
      p.consentText,
      p.consentIp,
    ]),
  ];
  // The BOM makes Excel read the accents as UTF-8.
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="prospectos-${todayKey()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
