import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { dateTimeInZone, dayKey, startOfDay, todayKey } from "@/lib/dates";
import { startOfMonth } from "@/lib/limits";
import { CHANNELS, CHANNEL_LABELS, STATUSES, STATUS_LABELS, STATUS_TONES } from "@/lib/prospects";
import { formatMxPhone, whatsAppLink } from "@/lib/whatsapp/link";
import { deleteProspect, deleteWeeklyMenu } from "@/app/actions/prospects";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FilterChip } from "@/components/ui/FilterChip";
import { SearchField } from "@/components/ui/SearchField";
import { ConfirmDelete } from "@/components/prospects/ConfirmDelete";
import { MenuUpload } from "@/components/prospects/MenuUpload";
import { StatusSelect } from "@/components/prospects/StatusSelect";

/** Monday 00:00 in Mexico. */
function startOfWeek(): Date {
  const today = startOfDay(todayKey());
  const weekday = (new Date(`${todayKey()}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
  return startOfDay(dayKey(new Date(today.getTime() - weekday * 24 * 3600_000 + 12 * 3600_000)));
}

export default async function ProspectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; canal?: string; estado?: string }>;
}) {
  const { userId } = await requireUser();
  const params = await searchParams;
  const query = params.q?.trim() || undefined;
  const channel = CHANNELS.find((c) => c === params.canal);
  const status = STATUSES.find((s) => s === params.estado);

  const formKey = await prisma.formKey.findUnique({ where: { userId }, select: { id: true } });
  if (!formKey) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-text">Prospectos</h1>
        <p className="max-w-prose text-sm text-text-2">
          Aquí aparecen las personas que se registran en el formulario de tu sitio web. Tu cuenta
          todavía no tiene un formulario conectado.
        </p>
      </div>
    );
  }

  const digits = query?.replace(/\D/g, "");
  const where: Prisma.ProspectWhereInput = {
    userId,
    channel,
    status,
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            ...(digits ? [{ whatsapp: { contains: digits } }] : []),
          ],
        }
      : {}),
  };

  const [total, prospects, menu, week, month] = await Promise.all([
    prisma.prospect.count({ where: { userId } }),
    prisma.prospect.findMany({ where, orderBy: { createdAt: "desc" } }),
    prisma.weeklyMenu.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } }),
    countByChannel(userId, startOfWeek()),
    countByChannel(userId, startOfMonth()),
  ]);

  const href = (next: { canal?: string; estado?: string }) => {
    const qs = new URLSearchParams();
    const merged = { q: query, canal: channel, estado: status, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, v);
    return `/prospectos${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-text">
          Prospectos <span className="font-mono text-sm font-medium text-text-3">{total}</span>
        </h1>
        {/* A plain <a>: it downloads a file, it is not a page */}
        <a href="/prospectos/exportar" download className={buttonVariants({ variant: "secondary", size: "sm" })}>
          Exportar a Excel
        </a>
      </div>

      <Card className="flex flex-col gap-3 p-4.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="text-sm font-bold text-text">Menú de la semana</div>
          {menu ? (
            <p className="mt-0.5 text-[12.5px] text-text-3">
              <a href={menu.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                {menu.fileName}
              </a>{" "}
              · subido el {dateTimeInZone(menu.createdAt)}
            </p>
          ) : (
            <p className="mt-0.5 text-[12.5px] text-warning">
              Falta subir el PDF. Mientras tanto, tu página registra a la gente pero no entrega menú.
            </p>
          )}
        </div>
        <div className="flex items-start gap-2">
          {menu && <ConfirmDelete label={`Eliminar ${menu.fileName}`} action={deleteWeeklyMenu.bind(null, menu.id)} />}
          <MenuUpload userId={userId} hasMenu={!!menu} />
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <CountCard title="Esta semana" counts={week} />
        <CountCard title="Este mes" counts={month} />
      </div>

      <div className="flex flex-col gap-2.5">
        <SearchField
          placeholder="Buscar por nombre o teléfono…"
          defaultValue={query}
          keep={{ canal: channel, estado: status }}
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          <FilterChip label="Todos" active={!status} href={href({ estado: undefined })} />
          {STATUSES.map((s) => (
            <FilterChip key={s} label={STATUS_LABELS[s]} active={status === s} href={href({ estado: s })} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por canal">
          <FilterChip label="Todos los canales" active={!channel} href={href({ canal: undefined })} />
          {CHANNELS.map((c) => (
            <FilterChip key={c} label={CHANNEL_LABELS[c]} active={channel === c} href={href({ canal: c })} />
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {prospects.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-text-3">
            {total > 0 ? "Ningún prospecto coincide con el filtro." : "Todavía no hay registros. Comparte el enlace de tu página del menú."}
          </p>
        ) : (
          <ul>
            {prospects.map((p) => (
              <li
                key={p.id}
                className="grid gap-3 border-b border-border px-4 py-4 last:border-0 md:grid-cols-[1.5fr_1.4fr_9rem] md:items-start md:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold break-words text-text">{p.name}</span>
                    <Badge tone={STATUS_TONES[p.status]}>{STATUS_LABELS[p.status]}</Badge>
                  </div>
                  <div className="mt-0.5 font-mono text-[12.5px] tabular-nums text-text-2">{formatMxPhone(p.whatsapp)}</div>
                  {p.email && <div className="text-[12.5px] break-all text-text-3">{p.email}</div>}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[12.5px]">
                  <dt className="text-text-3">Canal</dt>
                  <dd className="break-words text-text-2">
                    {CHANNEL_LABELS[p.channel]}
                    {p.referredBy && ` (${p.referredBy})`}
                  </dd>
                  <dt className="text-text-3">Registro</dt>
                  <dd className="text-text-2">{dateTimeInZone(p.createdAt)}</dd>
                  <dt className="text-text-3">Última descarga</dt>
                  <dd className="text-text-2">{dateTimeInZone(p.lastDownloadAt)}</dd>
                </dl>
                <StatusSelect prospectId={p.id} name={p.name} status={p.status} labels={STATUS_LABELS} />
                <div className="flex flex-wrap items-center gap-2 md:col-span-3">
                  <a
                    href={whatsAppLink(p.whatsapp, `Hola ${p.name.split(/\s+/)[0]}, `)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    WhatsApp
                  </a>
                  {p.patientId ? (
                    <Link href={`/pacientes/${p.patientId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      Ver paciente
                    </Link>
                  ) : (
                    <Link href={`/pacientes/nuevo?prospecto=${p.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      Convertir a paciente
                    </Link>
                  )}
                  <ConfirmDelete label={`Eliminar a ${p.name}`} action={deleteProspect.bind(null, p.id)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="text-[12.5px] text-text-3">
        Mostrando {prospects.length} de {total} prospecto{total === 1 ? "" : "s"}
      </p>
    </div>
  );
}

async function countByChannel(userId: string, since: Date) {
  const rows = await prisma.prospect.groupBy({
    by: ["channel"],
    where: { userId, createdAt: { gte: since } },
    _count: true,
  });
  return CHANNELS.map((c) => ({ channel: c, count: rows.find((r) => r.channel === c)?._count ?? 0 })).filter(
    (r) => r.count > 0,
  );
}

function CountCard({ title, counts }: { title: string; counts: Awaited<ReturnType<typeof countByChannel>> }) {
  return (
    <Card className="p-4.5">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-text-3">{title}</div>
      <div className="mt-1.5 font-mono text-[26px] font-semibold tabular-nums text-text">
        {counts.reduce((sum, c) => sum + c.count, 0)}
      </div>
      <p className="mt-0.5 text-[12.5px] text-text-3">
        {counts.length ? counts.map((c) => `${CHANNEL_LABELS[c.channel]} ${c.count}`).join(" · ") : "Sin registros"}
      </p>
    </Card>
  );
}
