"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { QrCode } from "@/components/QrCode";
import { ErrorState, Panel, primaryButton, secondaryButton } from "@/components/ui";

type Issued = { reportId: string; url: string; payload: unknown; signature: string; kid: string };

export function SignedReport({ appraisalId }: { appraisalId: string }) {
  const [report, setReport] = useState<Issued | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      setReport(await api<Issued>(`/appraisals/${appraisalId}/report`, "POST", {}));
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false); // no clipboard over plain http; the link is on screen to copy by hand
    }
  }

  function download(issued: Issued) {
    const { payload, signature, kid } = issued;
    const blob = new Blob([JSON.stringify({ payload, signature, kid }, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `trade-in-report-${issued.reportId}.json`;
    link.click();
    URL.revokeObjectURL(href);
  }

  return (
    <Panel title="Signed scan report" className="border-[var(--peach)]">
      <p className="text-sm leading-6 text-[var(--text-muted)]">
        Give the buyer or seller a QR code. It opens a page that shows whether this report changed since it was signed.
      </p>
      {error && (
        <div className="mt-3">
          <ErrorState error={error} onRetry={create} />
        </div>
      )}
      {!report ? (
        <button type="button" onClick={create} disabled={busy} className={`${primaryButton} mt-4 w-full`}>
          {busy ? "SIGNING..." : "CREATE SIGNED REPORT"}
        </button>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-4">
          <QrCode text={report.url} label="QR code that opens the verification page for this report" />
          <p className="break-all text-center font-mono-code text-xs">{report.url}</p>
          {/localhost|127\.0\.0\.1/.test(report.url) && (
            <p className="text-center text-sm text-[var(--warn)]">
              Another phone can&apos;t open a localhost link. Open the app by this computer&apos;s network address, then create the report again.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/verify/${report.reportId}`} className={primaryButton}>
              OPEN VERIFY PAGE
            </Link>
            <button type="button" onClick={() => copy(report.url)} className={secondaryButton}>
              {copied ? "COPIED" : "COPY LINK"}
            </button>
            <Link href={`/verify/${report.reportId}?print=1`} className={secondaryButton}>
              SAVE AS PDF
            </Link>
            <button type="button" onClick={() => download(report)} className={secondaryButton}>
              DATA FILE (.JSON)
            </button>
          </div>
          <p className="text-center text-sm text-[var(--text-muted)]">
            The PDF is for reading. The data file is for the &quot;Check a copy&quot; page.
          </p>
        </div>
      )}
    </Panel>
  );
}
