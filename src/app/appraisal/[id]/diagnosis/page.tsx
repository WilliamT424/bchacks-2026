"use client";

// PLAN.md §16.6 S5. The diagnosis and parts lookup run once, on the first visit; after that this page
// only reads what is stored (a new diagnosis would throw away the dealer's selection).
import { ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { CodeChip, ErrorState, ghostButton, LikelihoodMeter, Loading, Notice, PageShell, Pill, primaryButton, type Tone } from "@/components/ui";
import type { Finding } from "@/lib/ai/schemas";
import type { Appraisal } from "@/lib/db/appraisals";
import { listNeeds, type PartNeedRef } from "@/lib/parts/needs";
import type { PartsResult } from "@/lib/parts/types";
import { PartRow } from "./PartRow";

const URGENCY: Record<Finding["urgency"], { label: string; tone: Tone }> = {
  safety: { label: "Safety problem", tone: "bad" },
  soon: { label: "Fix soon", tone: "warn" },
  monitor: { label: "Keep an eye on it", tone: "info" },
  cosmetic: { label: "Minor", tone: "neutral" },
};
const DRIVEABLE: Record<Finding["driveable"], { label: string; tone: Tone }> = {
  yes: { label: "Driveable", tone: "ok" },
  "yes-with-caution": { label: "Drive with caution", tone: "warn" },
  no: { label: "Not driveable", tone: "bad" },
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
  return (
    <section className="overflow-hidden rounded-md border border-separator bg-surface shadow-card">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <CodeChip code={finding.code} />
          <h2 className="text-[17px] font-semibold leading-snug">{finding.title}</h2>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Pill tone={urgency.tone}>{urgency.label}</Pill>
          <Pill tone={driveable.tone}>{driveable.label}</Pill>
          {unverified && <Pill tone="warn">AI description, unverified</Pill>}
        </div>
        <p className="mt-3 text-[15px] leading-6 text-muted">{finding.plainEnglish}</p>
      </div>

      <div className="border-t border-separator p-4">
        <h3 className="text-[13px] font-semibold text-muted">Likely causes</h3>
        <ol className="mt-2 space-y-3">
          {finding.causes.map((cause) => (
            <li key={cause.id} className="rounded-sm bg-surface-2 p-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p className="font-semibold">{cause.title}</p>
                <LikelihoodMeter likelihood={cause.likelihood} />
              </div>
              <p className="mt-1.5 text-[15px] leading-6 text-muted">{cause.why}</p>
              <p className="mt-2 text-[15px] leading-6">
                <span className="text-muted">Repair: </span>
                {cause.repair}
              </p>
              {cause.laborHours.high > 0 && (
                <p className="tnum mt-1 flex items-center gap-1.5 text-[13px] text-muted">
                  <Clock size={14} aria-hidden />
                  {cause.laborHours.low}–{cause.laborHours.high} h labor
                </p>
              )}
              {cause.confirmBy.length > 0 && (
                <details className="group mt-1">
                  <summary className={`${ghostButton} -ml-2 cursor-pointer`}>
                    <ChevronRight size={18} aria-hidden className="transition-transform duration-150 group-open:rotate-90" />
                    How to confirm
                  </summary>
                  <ul className="mb-1 list-disc space-y-1 pl-6 text-[15px] leading-6 text-muted marker:text-faint">
                    {cause.confirmBy.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </details>
              )}
              {cause.parts.length > 0 && (
                <div className="mt-2">
                  <p className="text-[13px] font-semibold text-muted">Parts needed</p>
                  <ul aria-label={`Parts for ${cause.title}`} className="mt-1 divide-y divide-separator rounded-sm bg-surface">
                    {cause.parts.map((part, partIndex) => {
                      const need = needs.find((n) => n.findingCode === finding.code && n.causeId === cause.id && n.partIndex === partIndex);
                      return (
                        <PartRow
                          key={partIndex}
                          label={[part.partType, part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}
                          status={need ? "Not looked up" : "Labor only"}
                          result={parts.find((p) => p.needKey === need?.needKey)}
                        />
                      );
                    })}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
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
          <>
            <p className="text-muted">There is no scan to diagnose yet.</p>
            <Link href={`/appraisal/${id}/connect`} className={`${primaryButton} w-full`}>
              Scan the car
            </Link>
          </>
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

      <p className="px-1 text-[17px] leading-7">{diagnosis.summaryForDealer}</p>

      {step && <Loading label={step} />}
      {error && <ErrorState error={error} onRetry={load} />}

      {count === 0 && <p className="text-muted">No fault codes, so there are no repairs to suggest.</p>}
      {diagnosis.findings.map((finding) => (
        <FindingCard
          key={finding.code}
          finding={finding}
          needs={needs}
          parts={parts}
          unverified={result.unverifiedCodes.includes(finding.code)}
        />
      ))}

      <div className="space-y-2 px-1 text-[13px] leading-5 text-muted">
        {diagnosis.generalNotes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>{diagnosis.disclaimer}</p>
        <p className="font-semibold text-fg">Codes are symptoms. Confirm the cause before ordering parts.</p>
      </div>
    </PageShell>
  );
}
