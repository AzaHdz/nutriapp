import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { ageInYears } from "@/lib/calculations";
import { MealPlan } from "@/lib/ai/planSchema";
import { PlanView } from "@/components/PlanView";
import { PlanSummary } from "@/components/PlanSummary";
import { PlanPanel } from "@/components/PlanPanel";
import { Card } from "@/components/ui/Card";
import { Stat } from "@/components/ui/Stat";
import { Badge } from "@/components/ui/Badge";
import { ApproveButton } from "@/components/ConsultationActions";
import { PlanSetup } from "@/components/PlanSetup";
import { BodyFatReference } from "@/components/BodyFatReference";
import { BODY_FAT_METHOD_LABELS, durninWomersleyDensity, type BodyFatMethod } from "@/lib/bodyFat";
import { FormulaInfo } from "@/components/FormulaInfo";
import { bodyFatMethodLabel, explainBodyFat, formulaDefaults, isFatEquation } from "@/lib/formulas";
import { PlanSettings } from "@/lib/planSettings";

export default async function ConsultationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId } = await requireUser();

  const consultation = await prisma.consultation.findFirst({
    where: { id, userId },
    include: { patient: true, user: { select: { defaultBmrFormula: true, defaultFatEquation: true } } },
  });
  if (!consultation) notFound();
  const defaults = formulaDefaults(consultation.user);

  const plan = consultation.finalPlan ? MealPlan.parse(consultation.finalPlan) : null;
  // Consultations from before the pre-step have no settings; the form starts from defaults
  const parsedSettings = PlanSettings.safeParse(consultation.planSettings);
  const savedSettings = parsedSettings.success ? parsedSettings.data : null;

  const measurements: [string, number | null, string][] = [
    ["Peso", consultation.weight, "kg"],
    ["Altura", consultation.height, "cm"],
    ["Cintura", consultation.waist, "cm"],
    ["Cadera", consultation.hip, "cm"],
    ["Cuello", consultation.neck, "cm"],
    ["Brazo", consultation.arm, "cm"],
    ["Grasa", consultation.bodyFatPct, "%"],
  ];
  const age = ageInYears(consultation.patient.birthDate);
  const method =
    consultation.bodyFatMethod && consultation.bodyFatMethod in BODY_FAT_METHOD_LABELS
      ? (consultation.bodyFatMethod as BodyFatMethod)
      : null;
  // Skinfold results saved before the choice existed were Siri
  const fatEquation = isFatEquation(consultation.fatEquation) ? consultation.fatEquation : "siri";
  const bodyFatMethod = method ? bodyFatMethodLabel(method, fatEquation) : null;
  const skinfolds: [string, number | null][] = [
    ["Bicipital", consultation.skinfoldBiceps],
    ["Tricipital", consultation.skinfoldTriceps],
    ["Subescapular", consultation.skinfoldSubscapular],
    ["Suprailiaco", consultation.skinfoldSuprailiac],
  ];
  const hasSkinfolds = skinfolds.some(([, v]) => v != null);
  const skinfoldValues = {
    biceps: consultation.skinfoldBiceps,
    triceps: consultation.skinfoldTriceps,
    subscapular: consultation.skinfoldSubscapular,
    suprailiac: consultation.skinfoldSuprailiac,
  };
  const bodyFatExplanation =
    method && consultation.bodyFatPct != null
      ? explainBodyFat({
          method,
          pct: consultation.bodyFatPct,
          fatEquation,
          density:
            method === "skinfolds"
              ? durninWomersleyDensity({ gender: consultation.patient.gender, age, ...skinfoldValues })
              : null,
          skinfoldSum:
            method === "skinfolds"
              ? skinfolds.reduce((sum, [, v]) => sum + (v ?? 0), 0)
              : null,
          neckCm: consultation.neck,
          waistCm: consultation.waist,
          hipCm: consultation.hip,
          heightCm: consultation.height,
        })
      : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-text-3">
            <Link href={`/pacientes/${consultation.patientId}`} className="hover:underline">
              {consultation.patient.name}
            </Link>{" "}
            · {ageInYears(consultation.patient.birthDate)} años ·{" "}
            {consultation.createdAt.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-text">
              {plan ? `Plan alimenticio · ${consultation.patient.name.split(" ")[0]}` : "Consulta"}
            </h1>
            {plan && <Badge tone="primary">✦ Generado por IA</Badge>}
            {consultation.approvedAt ? (
              <Badge tone="success">Aprobado</Badge>
            ) : plan ? (
              <Badge tone="warning">Borrador — pendiente de aprobar</Badge>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {plan && <ApproveButton consultationId={consultation.id} approved={Boolean(consultation.approvedAt)} />}
        </div>
      </div>

      {/* Anthropometrics */}
      <Card className="p-5">
        <div className="grid grid-cols-4 gap-4 sm:grid-cols-7">
          {measurements.map(([label, value, unit]) => (
            <Stat key={label} label={label} value={value ?? "—"} unit={value != null ? unit : undefined} />
          ))}
        </div>
        {hasSkinfolds && (
          <p className="mt-3 text-[12.5px] tabular-nums text-text-2">
            <span className="text-text-3">Pliegues (mm): </span>
            {skinfolds.map(([label, v]) => `${label} ${v ?? "—"}`).join(" · ")}
          </p>
        )}
        {consultation.bodyFatPct != null && (
          <div className="mt-4 border-t border-border pt-4">
            <p className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-text-3">
              <span>
                % grasa {consultation.bodyFatPct.toFixed(1)}%{bodyFatMethod ? ` · ${bodyFatMethod}` : ""} contra la
                referencia de su edad
              </span>
              {bodyFatExplanation && <FormulaInfo {...bodyFatExplanation} />}
            </p>
            <BodyFatReference pct={consultation.bodyFatPct} age={age} gender={consultation.patient.gender} />
          </div>
        )}
        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          {(
            [
              ["Diagnóstico", consultation.diagnosis],
              ["Resultados", consultation.results],
              ["Objetivos", consultation.goals],
              ["Restricciones", consultation.restrictions],
            ] as const
          )
            .filter(([, text]) => text)
            .map(([label, text]) => (
              <div key={label}>
                <p className="text-xs text-text-3">{label}</p>
                <p className="whitespace-pre-line text-sm text-text">{text}</p>
              </div>
            ))}
        </div>
      </Card>

      {/* Pre-step: energy target, meals and macros before calling the AI */}
      <PlanSetup
        consultationId={consultation.id}
        hasPlan={Boolean(plan)}
        saved={savedSettings}
        defaultFormula={defaults.bmrFormula}
        patient={{
          weightKg: consultation.weight,
          heightCm: consultation.height,
          age,
          gender: consultation.patient.gender,
        }}
      />

      {/* Plan */}
      {plan && (
        <PlanPanel
          consultationId={consultation.id}
          plan={plan}
          readView={
            <>
              <PlanView plan={plan} />
              {consultation.promptVersion && (
                <p className="text-xs text-text-3">
                  Generado con {consultation.aiModel ?? "modelo desconocido"} ({consultation.promptVersion}) ·{" "}
                  {consultation.inputTokens ?? "?"} tokens entrada / {consultation.outputTokens ?? "?"} salida
                </p>
              )}
            </>
          }
          summary={
            <>
              <PlanSummary plan={plan} />
              {plan.generalRecommendations.length > 0 && (
                <Card className="p-5">
                  <div className="mb-2.5 font-display text-[15px] font-bold text-text">Recomendaciones</div>
                  <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px] text-text-2">
                    {plan.generalRecommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[11.5px] text-text-3">Aparecen al final del PDF.</p>
                </Card>
              )}
            </>
          }
        />
      )}
    </div>
  );
}
