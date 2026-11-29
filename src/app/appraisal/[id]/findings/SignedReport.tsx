"use client";

import { Check, Copy, FileText, FileJson, PenLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { QrCode } from "@/components/QrCode";
import { ShareLinkButton } from "@/components/ShareLinkButton";
import { ErrorState, Notice, Panel, primaryButton, secondaryButton, Spinner } from "@/components/ui";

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
    <Panel
      id="signed-report"
      title="Signed scan report"
      note="Give the buyer or seller the QR code. It opens a page that shows whether this report changed since it was signed."
    >
      {error && (
        <div className="mb-4">
          <ErrorState error={error} onRetry={create} />
        </div>
      )}
      {!report ? (
        <button type="button" onClick={create} disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? <Spinner /> : <PenLine size={20} aria-hidden />}
          {busy ? "Signing…" : "Create signed report"}
        </button>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-md bg-white p-3 shadow-card">
            <QrCode text={report.url} label="QR code that opens the verification page for this report" />
          </div>
          <p translate="no" className="max-w-full break-all text-center font-mono-code text-[13px] text-muted">
            {report.url}
          </p>
          {/localhost|127\.0\.0\.1/.test(report.url) && (
            <Notice tone="warn">
              This link only opens on this phone. For another phone to scan it, the app has to be opened at a public HTTPS address.
            </Notice>
          )}
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <Link href={`/verify/${report.reportId}`} className={primaryButton}>
              Open verify page
            </Link>
            <button type="button" onClick={() => copy(report.url)} className={secondaryButton}>
              {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <ShareLinkButton
              url={report.url}
              title="Signed scan report"
              text="Check whether this car's scan report changed since it was signed:"
            />
            <Link href={`/verify/${report.reportId}?print=1`} className={secondaryButton}>
              <FileText size={18} aria-hidden />
              Save as PDF
            </Link>
            <button type="button" onClick={() => download(report)} className={secondaryButton}>
              <FileJson size={18} aria-hidden />
              Data file (.json)
            </button>
          </div>
          <p className="text-center text-[13px] text-muted">The PDF is for reading. The data file is for the &ldquo;Check a copy&rdquo; page.</p>
          <p className="sr-only" aria-live="polite">
            {copied ? "Link copied" : ""}
          </p>
        </div>
      )}
    </Panel>
  );
}
