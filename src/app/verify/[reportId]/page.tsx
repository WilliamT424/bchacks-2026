"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ReportFacts } from "@/components/ReportFacts";
import { SaveAsPdf } from "@/components/SaveAsPdf";
import { ErrorState, Loading, PageShell, Panel } from "@/components/ui";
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

  const load = useCallback(() => {
    setError(null);
    verify(reportId)
      .then(setResult)
      .catch((err) => setError(asFailure(err)));
  }, [reportId]);

  useEffect(load, [load]);

  return (
    <main className="app-background min-h-screen px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-[780px]">
        <header className="mb-6 text-white sm:mb-8">
          <p className="font-mono-code text-xs tracking-[0.24em] text-[var(--peach)]">TRADE-IN TRUTH</p>
          <h1 className="font-display mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Report check</h1>
          <p className="mt-2 max-w-[60ch] text-sm leading-6 text-white/75">
            A public verification page for this vehicle scan. Check whether the report is unchanged since it was signed.
          </p>
        </header>

          <section className="report-light report-check-surface border border-[var(--border)] bg-[var(--bg)] p-4 text-[var(--text)] shadow-[0_18px_48px_rgba(0,0,0,0.28)] sm:p-7">
          {error && <ErrorState error={error} onRetry={load} />}
          {!result && !error && <Loading label="CHECKING THE SIGNATURE..." />}
          {result && (
            <>
              <VerifyBanner verdict={result.verdict} scannedAt={result.report?.scannedAt} />

              {result.report && (
                <p className="mt-4 text-sm leading-6 text-[var(--text-muted)]">
                  {result.checkedOnDevice ? "Checked by your device and by the server." : "Checked by the server."} A pass means the report
                  has not changed since it was signed. It is not a mechanical inspection.
                </p>
              )}

              {result.report && result.verdict.status !== "verified" && (
                <p className="mt-4 border border-[var(--bad)] p-3 text-sm font-semibold">
                  Do not rely on the details below: they did not pass the check.
                </p>
              )}

              {result.report && (
                <div className="mt-6 space-y-5">
                  <ReportFacts report={result.report} />
                </div>
              )}
            </>
          )}
          {result.report && result.verdict.status === "verified" && <SaveAsPdf reportId={reportId} />}
          {result.report && result.verdict.status === "verified" && (
            <Panel title="What to ask the seller">
              <ul className="list-disc space-y-2 pl-5 text-sm">
                {sellerQuestions(result.report).map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </Panel>
          )}
          {result.report && <ReportFacts report={result.report} />}
        </>
      )}
    </PageShell>
  );
}