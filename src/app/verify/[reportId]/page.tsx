"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiFailure, asFailure } from "@/components/api";
import { HandoverCheck } from "@/components/HandoverCheck";
import { RepairProofPanel } from "@/components/RepairProofPanel";
import { ReportFacts } from "@/components/ReportFacts";
import { ReportPhotos } from "@/components/ReportPhotos";
import { SaveAsPdf } from "@/components/SaveAsPdf";
import { ErrorState, Loading, Notice, PageShell, Panel, secondaryButton } from "@/components/ui";
import { VerifyBanner } from "@/components/VerifyBanner";
import { verifyReport, type VerifyResult } from "@/components/verifyReport";
import { sellerQuestions } from "@/lib/rules/sellerQuestions";

export default function VerifyPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  // The dealer arrives from an appraisal (?from=id) and needs a way back; a buyer scanning the QR code does not.
  const [from, setFrom] = useState<string | null>(null);
  // ?before=<reportId> asks for a before/after comparison with that earlier report (issue #115).
  const [before, setBefore] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const safe = (value: string | null) => (value && /^[A-Za-z0-9_-]+$/.test(value) ? value : null);
    setFrom(safe(query.get("from")));
    setBefore(safe(query.get("before")));
  }, []);

  const load = useCallback(() => {
    setError(null);
    verifyReport(reportId)
      .then(setResult)
      .catch((err) => setError(asFailure(err)));
  }, [reportId]);

  useEffect(load, [load]);

  return (
    <PageShell
      title="Report check"
      back={from ? { href: `/appraisal/${from}/findings`, label: "Findings" } : undefined}
      subtitle="A public verification page for this vehicle scan. Check whether the report is unchanged since it was signed."
    >
      {error && <ErrorState error={error} onRetry={load} />}
      {!result && !error && <Loading label="Checking the signature…" />}
      {result && (
        <>
          <section aria-label="Result" className="space-y-2">
            <VerifyBanner verdict={result.verdict} scannedAt={result.report?.scannedAt} />
            {result.report && (
              <p className="flex items-start gap-2 px-4 text-[13px] leading-[18px] text-muted">
                <ShieldCheck size={16} aria-hidden className="mt-px shrink-0" />
                <span>
                  {result.checkedOnDevice ? "Checked by your device and by the server." : "Checked by the server."} A pass means the report
                  has not changed since it was signed. It is not a mechanical inspection.
                </span>
              </p>
            )}
          </section>
          {result.report && result.verdict.status !== "verified" && (
            <Notice tone="bad">Do not rely on the details below: they did not pass the check.</Notice>
          )}
          {result.report && result.verdict.status === "verified" && <SaveAsPdf reportId={reportId} />}
          {result.report && result.verdict.status === "verified" && before && <RepairProofPanel reportId={reportId} beforeId={before} />}
          {result.report && result.verdict.status === "verified" && (
            <Link href={`/verify/${encodeURIComponent(reportId)}/sticker`} className={`${secondaryButton} w-full print:hidden`}>
              Print a window sticker
            </Link>
          )}
          {result.report && result.verdict.status === "verified" && (
            <Panel title="What to ask the seller" flush>
              <ul className="ios-rows">
                {sellerQuestions(result.report).map((q) => (
                  <li key={q} className="px-4 py-3 text-[17px] leading-[22px]">
                    {q}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {/* A real report is compared from the appraisal's findings screen, after the car is scanned again. */}
          {result.report?.demo && result.verdict.status === "verified" && !before && (
            <div className="print:hidden">
              <HandoverCheck
                reportId={reportId}
                against={{ demo: true }}
                title="At handover"
                buttonLabel="Try a demo re-scan"
                note="Shows what a second scan on handover day could find, using a built-in demo scan of the demo car."
              />
            </div>
          )}
          {result.report && result.verdict.status === "verified" && result.report.photos && <ReportPhotos reportId={reportId} />}
          {result.report && <ReportFacts report={result.report} />}
          {result.report && result.verdict.status === "verified" && (
            <Link href={`/verify/compare?a=${reportId}`} className={`${secondaryButton} w-full print:hidden`}>
              Compare with another car
            </Link>
          )}
        </>
      )}
    </PageShell>
  );
}
