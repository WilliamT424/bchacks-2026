"use client";

// Step 6 of the step bar: the customer's link and QR code on a screen of their own (#151).
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { appraisalSteps, factsFor } from "@/components/appraisalSteps";
import { ShareReport } from "@/components/ShareReport";
import { ErrorState, Loading, PageShell, primaryButton } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";

export default function SharePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Appraisal | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Appraisal>(`/appraisals/${id}`)
      .then(setData)
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const facts = data && factsFor(data);
  const ready = appraisalSteps(id, facts || factsFor({ scan: null, diagnosis: null, estimate: null, order: null })).some(
    (step) => step.id === "share" && step.available,
  );
  // A car with codes is shared after its estimate; a clean car straight from the findings.
  const back = facts?.hasCodes
    ? { href: `/appraisal/${id}/estimate`, label: "Estimate" }
    : { href: `/appraisal/${id}/findings`, label: "Findings" };
  // What is still missing before there is a report to share.
  const next = facts?.scanned
    ? { href: `/appraisal/${id}/diagnosis`, label: "See likely repairs", text: "Review the repair estimate before sharing the report." }
    : { href: `/appraisal/${id}/connect`, label: "Scan the car", text: "Scan the car before sharing a report." };

  return (
    <PageShell steps={{ appraisalId: id, current: "share" }} title="Share" back={back}>
      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !data ? (
        <Loading label="Loading the appraisal…" />
      ) : ready ? (
        <ShareReport appraisalId={id} canShareOffer={Boolean(facts?.hasCodes && data.estimate?.tradeIn)} />
      ) : (
        <div className="rounded-lg bg-surface p-4">
          <p className="text-[17px]">{next.text}</p>
          <Link href={next.href} className={`${primaryButton} mt-4 w-full`}>
            {next.label}
          </Link>
        </div>
      )}
    </PageShell>
  );
}
