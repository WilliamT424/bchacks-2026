"use client";

// PLAN.md §16.6 S5. The diagnosis and parts lookup run once, on the first visit; after that this page
// only reads what is stored (a new diagnosis would throw away the dealer's selection).
import { Info } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { CodeChip, ErrorState, Loading, PageShell, Panel, primaryButton } from "@/components/ui";
import type { Finding } from "@/lib/ai/schemas";
import type { Appraisal } from "@/lib/db/appraisals";
import { listNeeds, type PartNeedRef } from "@/lib/parts/needs";
import type { PartsResult } from "@/lib/parts/types";
import { PartRow } from "./PartRow";

const URGENCY = { safety: "Safety problem", soon: "Fix soon", monitor: "Keep an eye on it", cosmetic: "Minor" } as const;
const DRIVEABLE = { yes: "yes", "yes-with-caution": "with caution", no: "no" } as const;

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
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3">
        <CodeChip code={finding.code} />
        <h2 className="font-display text-xl font-bold">{finding.title}</h2>
      </div>
      {unverified && <p className="mt-2 font-mono-code text-xs text-[var(--warn)]">AI description, unverified</p>}
      <p className="mt-2 font-mono-code text-xs text-[var(--text-muted)]">
        {URGENCY[finding.urgency].toUpperCase()} · DRIVEABLE: {DRIVEABLE[finding.driveable].toUpperCase()}
      </p>
      <p className="mt-3 text-sm leading-6">{finding.plainEnglish}</p>

      <h3 className="mt-5 font-semibold">Likely causes</h3>
      <ol className="mt-2 space-y-4">
        {finding.causes.map((cause) => (
          <li key={cause.id} className="border border-[var(--border)] bg-[var(--surface-2)] p-3">
            <p className="font-semibold">{cause.title}</p>
            <p className="font-mono-code text-xs uppercase text-[var(--text-muted)]">Likelihood: {cause.likelihood}</p>
            <p className="mt-2 text-sm text-[var(--text-muted)]">{cause.why}</p>
            <p className="mt-2 text-sm">
              Repair: {cause.repair}
              {cause.laborHours.high > 0 && ` (${cause.laborHours.low}–${cause.laborHours.high} h labor)`}
            </p>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-mono-code text-xs tracking-wider">HOW TO CONFIRM</summary>
              <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--text-muted)]">
                {cause.confirmBy.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </details>
            {cause.parts.length > 0 && (
              <ul aria-label={`Parts for ${cause.title}`}>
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
            )}
          </li>
        ))}
      </ol>
    </Panel>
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

  const back = { href: `/appraisal/${id}/findings`, label: "FINDINGS" };
  const result = data?.diagnosis;

  if (!result) {
    return (
      <PageShell steps={{ appraisalId: id, current: "repairs" }} eyebrow="DIAGNOSIS" title="LIKELY REPAIRS" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : step ? (
          <Loading label={step} />
        ) : (
          <>
            <p>There is no scan to diagnose yet.</p>
            <Link href={`/appraisal/${id}/connect`} className={primaryButton}>
              SCAN THE CAR
            </Link>
          </>
        )}
      </PageShell>
    );
  }

  const { diagnosis } = result;
  const parts = data.parts ?? [];
  const needs = listNeeds(diagnosis);

  return (
    <PageShell steps={{ appraisalId: id, current: "repairs" }} eyebrow="DIAGNOSIS" title="LIKELY REPAIRS" back={back}>
      <div className="space-y-3">
        {result.notice && (
          <p className="flex gap-2 border border-[var(--warn)] p-3 text-sm">
            <Info size={18} aria-hidden className="shrink-0 text-[var(--warn)]" />
            {result.notice}
          </p>
        )}
        {data.scan?.transport === "mock" && <p className="text-sm font-semibold text-[var(--warn)]">Demo data, not a real vehicle.</p>}
        <p className="leading-7">{diagnosis.summaryForDealer}</p>
      </div>

      {step && <Loading label={step} />}
      {error && <ErrorState error={error} onRetry={load} />}

      {diagnosis.findings.length === 0 && <p>No fault codes, so there are no repairs to suggest.</p>}
      {diagnosis.findings.map((finding) => (
        <FindingCard
          key={finding.code}
          finding={finding}
          needs={needs}
          parts={parts}
          unverified={result.unverifiedCodes.includes(finding.code)}
        />
      ))}

      <div className="space-y-2 text-sm text-[var(--text-muted)]">
        {diagnosis.generalNotes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>{diagnosis.disclaimer}</p>
        <p>Codes are symptoms. Confirm the cause before ordering parts.</p>
      </div>

      {data.estimate && (
        <Link href={`/appraisal/${id}/estimate`} className={`${primaryButton} w-full`}>
          REVIEW ESTIMATE →
        </Link>
      )}
    </PageShell>
  );
}
