"use client";

// PLAN.md §16.6 S5. The diagnosis and parts lookup run once, on the first visit; after that this page
// only reads what is stored (a new diagnosis would throw away the dealer's selection).
import { Ban, ChevronRight, CircleCheck, Clock, Eye, Info, OctagonAlert, TriangleAlert, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { AskAboutCar } from "@/components/AskAboutCar";
import { CodeChip, ErrorState, ghostButton, LikelihoodMeter, Loading, Notice, PageShell, Panel, Pill, primaryButton, type Tone } from "@/components/ui";
import type { Finding } from "@/lib/ai/schemas";
import type { Appraisal } from "@/lib/db/appraisals";
import { listNeeds, type PartNeedRef } from "@/lib/parts/needs";
import type { PartsResult } from "@/lib/parts/types";
import { PartRow } from "./PartRow";

// Each status pill carries an icon and a word, so it never relies on colour alone.
const URGENCY: Record<Finding["urgency"], { label: string; tone: Tone; Icon: LucideIcon }> = {
  safety: { label: "Safety problem", tone: "bad", Icon: OctagonAlert },
  soon: { label: "Fix soon", tone: "warn", Icon: TriangleAlert },
  monitor: { label: "Keep an eye on it", tone: "info", Icon: Eye },
  cosmetic: { label: "Minor", tone: "neutral", Icon: Info },
};
const DRIVEABLE: Record<Finding["driveable"], { label: string; tone: Tone; Icon: LucideIcon }> = {
  yes: { label: "Driveable", tone: "ok", Icon: CircleCheck },
  "yes-with-caution": { label: "Drive with caution", tone: "warn", Icon: TriangleAlert },
  no: { label: "Not driveable", tone: "bad", Icon: Ban },
};

function FindingCard({
  finding,
  needs,
  parts,
  unverified,
}: {
  finding: Finding;
  needs: PartNeedRef[];
  parts: PartsResult[];
  unverified: boolean;
}) {
  const urgency = URGENCY[finding.urgency];
  const driveable = DRIVEABLE[finding.driveable];
  const headingId = `finding-${finding.code}`;
  return (
    <section aria-labelledby={headingId}>
      <div className="rounded-lg bg-surface p-4">
        <CodeChip code={finding.code} />
        <h2 id={headingId} className="mt-2.5 text-title3">
          {finding.title}
        </h2>
        <p className="mt-1.5 text-[15px] leading-[21px] text-muted">{finding.plainEnglish}</p>
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          <Pill tone={urgency.tone} icon={<urgency.Icon size={14} aria-hidden />}>
            {urgency.label}
          </Pill>
          <Pill tone={driveable.tone} icon={<driveable.Icon size={14} aria-hidden />}>
            {driveable.label}
          </Pill>
          {unverified && (
            <Pill tone="warn" icon={<TriangleAlert size={14} aria-hidden />}>
              AI description, unverified
            </Pill>
          )}
        </div>
      </div>

      <div className="mb-2 mt-6 flex items-baseline justify-between gap-3 px-4">
        <h3 className="text-[15px] font-semibold text-muted">Likely causes</h3>
        <span className="tnum text-[15px] text-muted">{finding.causes.length}</span>
      </div>
      <ol className="ios-rows overflow-hidden rounded-lg bg-surface">
        {finding.causes.map((cause) => (
          <li key={cause.id} className="px-4 pb-3 pt-4">
            <p className="text-headline">{cause.title}</p>
            <div className="mt-1.5">
              <LikelihoodMeter likelihood={cause.likelihood} />
            </div>
            <p className="mt-2 text-[15px] leading-[21px] text-muted">{cause.why}</p>

            <p className="mt-3 flex gap-2.5 text-[15px] leading-[21px]">
              <Wrench size={18} aria-hidden className="mt-px shrink-0 text-muted" />
              <span>
                <span className="text-muted">Repair: </span>
                {cause.repair}
              </span>
            </p>
            {cause.laborHours.high > 0 && (
              <p className="tnum mt-1.5 flex items-center gap-2.5 text-[15px] text-muted">
                <Clock size={18} aria-hidden className="shrink-0" />
                {cause.laborHours.low}–{cause.laborHours.high} h labor
              </p>
            )}

            {cause.parts.length > 0 && (
              <div className="mt-3.5">
                <p className="px-1 text-[13px] font-semibold text-muted">Parts needed</p>
                <ul aria-label={`Parts for ${cause.title}`} className="ios-rows mt-1.5 overflow-hidden rounded-md bg-surface-2">
                  {cause.parts.map((part, partIndex) => {
                    const need = needs.find((n) => n.findingCode === finding.code && n.causeId === cause.id && n.partIndex === partIndex);
                    return (
                      <PartRow
                        key={partIndex}
                        label={part.partType}
                        detail={[part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}
                        status={need ? "Not looked up" : "Labor only"}
                        result={parts.find((p) => p.needKey === need?.needKey)}
                      />
                    );
                  })}
                </ul>
              </div>
            )}

            {cause.confirmBy.length > 0 && (
              <details className="group mt-1.5">
                <summary className={`${ghostButton} -ml-3 cursor-pointer`}>
                  <ChevronRight size={18} aria-hidden className="transition-transform duration-150 group-open:rotate-90" />
                  How to confirm
                </summary>
                <ul className="mb-2 list-disc space-y-1 pl-9 pr-1 text-[15px] leading-[21px] text-muted marker:text-faint">
                  {cause.confirmBy.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function DiagnosisPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Appraisal | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [step, setStep] = useState<string | null>("Reading the codes…");
  const running = useRef(false);

  const load = useCallback(async () => {
    // Development runs effects twice; one lookup is enough.
    if (running.current) return;
    running.current = true;
    setError(null);
    setStep("Reading the codes…");
    try {
      const read = () => api<Appraisal>(`/appraisals/${id}`);
      let appraisal = await read();
      if (appraisal.scan && !appraisal.diagnosis) {
        const { vehicle } = appraisal;
        setStep(`Ranking likely causes${vehicle ? ` for a ${vehicle.year} ${vehicle.model}` : ""}…`);
        await api(`/appraisals/${id}/diagnose`, "POST");
        appraisal = await read();
      }
      setData(appraisal);
      if (appraisal.diagnosis && !appraisal.parts) {
        setStep("Looking up parts…");
        await api(`/appraisals/${id}/parts`, "POST");
        setData(await read());
      }
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setStep(null);
      running.current = false;
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const back = { href: `/appraisal/${id}/findings`, label: "Findings" };
  const result = data?.diagnosis;

  if (!result) {
    return (
      <PageShell steps={{ appraisalId: id, current: "repairs" }} title="Likely repairs" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : step ? (
          <Loading label={step} />
        ) : (
          <div className="rounded-lg bg-surface p-4">
            <p className="text-[17px]">There is no scan to diagnose yet.</p>
            <Link href={`/appraisal/${id}/connect`} className={`${primaryButton} mt-4 w-full`}>
              Scan the car
            </Link>
          </div>
        )}
      </PageShell>
    );
  }

  const { diagnosis } = result;
  const parts = data.parts ?? [];
  const needs = listNeeds(diagnosis);
  const count = diagnosis.findings.length;

  return (
    <PageShell steps={{ appraisalId: id, current: "repairs" }}
      title="Likely repairs"
      subtitle={count > 0 ? `${count} fault code${count === 1 ? "" : "s"} to look at` : undefined}
      back={back}
      footer={
        data.estimate && (
          <Link href={`/appraisal/${id}/estimate`} className={primaryButton}>
            Review estimate
          </Link>
        )
      }
    >
      {(result.notice || data.scan?.transport === "mock") && (
        <div className="space-y-2">
          {result.notice && <Notice tone="info">{result.notice}</Notice>}
          {data.scan?.transport === "mock" && <Notice tone="warn">Demo data, not a real vehicle.</Notice>}
        </div>
      )}

      <Panel title="Summary">
        <p className="text-[17px] leading-[24px]">{diagnosis.summaryForDealer}</p>
      </Panel>

      <AskAboutCar appraisalId={id} />

      {step && <Loading label={step} />}
      {error && <ErrorState error={error} onRetry={load} />}

      {count === 0 && (
        <div className="rounded-lg bg-surface p-4 text-[17px] text-muted">No fault codes, so there are no repairs to suggest.</div>
      )}
      {diagnosis.findings.map((finding) => (
        <FindingCard
          key={finding.code}
          finding={finding}
          needs={needs}
          parts={parts}
          unverified={result.unverifiedCodes.includes(finding.code)}
        />
      ))}

      <div className="space-y-2 px-4 text-[13px] leading-[18px] text-muted">
        <p className="flex items-start gap-2 text-[15px] font-semibold leading-5 text-fg">
          <Info size={18} aria-hidden className="mt-px shrink-0 text-muted" />
          Codes are symptoms. Confirm the cause before ordering parts.
        </p>
        {diagnosis.generalNotes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>{diagnosis.disclaimer}</p>
      </div>
    </PageShell>
  );
}
