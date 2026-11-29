"use client";

import { ShieldCheck } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { HandoverCheck } from "@/components/HandoverCheck";
import { RepairProofPanel } from "@/components/RepairProofPanel";
import { ReportFacts } from "@/components/ReportFacts";
import { ReportPhotos } from "@/components/ReportPhotos";
import { SaveAsPdf } from "@/components/SaveAsPdf";
import { ErrorState, Loading, Notice, PageShell, Panel, Row, Rows } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import { SignedReportPayloadSchema, type SignedReportPayload } from "@/lib/report/payload";
import { checkReportInBrowser, type PublicJwk } from "@/lib/report/verifyBrowser";
import { sellerQuestions } from "@/lib/rules/sellerQuestions";

type ServerCheck = Verdict & { report?: { payload: unknown; signature: string; kid: string } };

type Result = { verdict: Verdict; report: SignedReportPayload | null; checkedOnDevice: boolean };

async function verify(reportId: string): Promise<Result> {
  const server = await api<ServerCheck>(`/reports/${encodeURIComponent(reportId)}/verify`);
  let verdict: Verdict = server;
  let checkedOnDevice = false;
  // WebCrypto only exists on https and localhost; without it the server's answer stands.
  if (server.report && globalThis.crypto?.subtle) {
    try {
      const key = await api<{ kid: string; jwk: PublicJwk }>("/report-key");
      const device = await checkReportInBrowser(server.report, key);
      checkedOnDevice = true;
      // A pass needs both checks to agree.
      if (server.status === "verified") verdict = device;
    } catch {
      checkedOnDevice = false;
    }
  }
  const parsed = SignedReportPayloadSchema.safeParse(server.report?.payload);
  return { verdict, report: parsed.success ? parsed.data : null, checkedOnDevice };
}

export default function VerifyPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const [result, setResult] = useState<Result | null>(null);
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
    verify(reportId)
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
          {result.report?.vinFromEcu && result.verdict.status === "verified" && (
            <div className="print:hidden">
              <Panel flush>
                <Rows>
                  <Row href={`/verify/${reportId}/history`} label="Scan history for this car" detail="Other signed scans with the same VIN" />
                </Rows>
              </Panel>
            </div>
          )}
          {result.report && <ReportFacts report={result.report} />}
        </>
      )}
    </PageShell>
  );
}
