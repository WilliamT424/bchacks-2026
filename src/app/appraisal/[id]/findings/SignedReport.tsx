"use client";

import { Check, ChevronRight, Copy, FileJson, FileText, PenLine, Radio, RotateCcw, ShieldCheck, Sticker } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { QrCode } from "@/components/QrCode";
import { ReadOnlyNote } from "@/components/ReadOnlyNote";
import { ErrorState, IconTile, Loading, Notice, Panel, Spinner, tintedButton } from "@/components/ui";
import { ListingCopy } from "./ListingCopy";
import type { Issued, SignedReportState } from "./useSignedReport";

// An action row in an inset list: blue label with its icon, like the actions on an iOS contact card.
const actionRow =
  "flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left text-[17px] text-accent transition-colors hover:bg-fill active:bg-surface-2";
const actionIcon = "flex w-[30px] shrink-0 justify-center";

export function SignedReport({ state }: { state: SignedReportState }) {
  const { appraisalId, report, busy, error, create } = state;
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true); // no clipboard over plain http; the link is on screen to copy by hand
    }
  }

  function download(issued: Issued) {
    const { payload, signature, kid } = issued;
    const blob = new Blob([JSON.stringify({ payload, signature, kid }, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `vouch-report-${issued.reportId}.json`;
    link.click();
    URL.revokeObjectURL(href);
  }

  return (
    <Panel
      id="signed-report"
      title="Signed scan report"
      flush={!!report}
      note={
        <>
          Give the buyer or seller the QR code. It opens a page that shows whether this report changed since it was signed.
          {report && <span className="mt-1 block">The PDF is for reading. The data file is for the &ldquo;Check a copy&rdquo; page.</span>}
          <ReadOnlyNote className="mt-2 !px-0" />
        </>
      }
    >
      {error && (
        <div className={report ? "p-4 pb-0" : "mb-4"}>
          <ErrorState error={error} onRetry={create} />
        </div>
      )}
      {report === undefined ? (
        <Loading label="Checking for a signed report…" />
      ) : !report ? (
        <>
          <div className="flex items-center gap-3.5">
            <IconTile color="var(--surface-3)">
              <PenLine size={18} aria-hidden />
            </IconTile>
            <div className="min-w-0">
              <p className="text-headline">Not signed yet</p>
              <p className="text-[15px] leading-5 text-muted">Sign this scan to get a QR code and a link.</p>
            </div>
          </div>
          <button type="button" onClick={create} disabled={busy} className={`${tintedButton} mt-4 w-full`}>
            {busy ? <Spinner /> : <PenLine size={20} aria-hidden />}
            {busy ? "Signing…" : "Create signed report"}
          </button>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-3 px-4 pb-4 pt-5">
            <div className="rounded-md bg-white p-3">
              <QrCode text={report.url} label="QR code that opens the verification page for this report" />
            </div>
            <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ok">
              <ShieldCheck size={18} aria-hidden />
              Signed
            </p>
            <p translate="no" className="max-w-full break-all text-center font-mono-code text-[13px] leading-[18px] text-muted">
              {report.url}
            </p>
            {/localhost|127\.0\.0\.1/.test(report.url) && (
              <Notice tone="warn">
                This link only opens on this phone. For another phone to scan it, the app has to be opened at a public HTTPS address.
              </Notice>
            )}
          </div>
          <div className="ml-4 h-[0.5px] bg-separator" />
          <ul className="ios-rows ios-rows-icons">
            <li>
              <Link href={`/verify/${report.reportId}?from=${appraisalId}`} className={actionRow}>
                <span className={actionIcon}>
                  <ShieldCheck size={22} aria-hidden />
                </span>
                <span className="flex-1">Open verify page</span>
                <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="-mr-1 shrink-0 text-faint opacity-70" />
              </Link>
            </li>
            <li>
              <Link href={`/appraisal/${appraisalId}/handover`} className={actionRow}>
                <span className={actionIcon}>
                  <Radio size={22} aria-hidden />
                </span>
                <span className="flex-1">Live handover check</span>
                <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="-mr-1 shrink-0 text-faint opacity-70" />
              </Link>
            </li>
            <li>
              <button type="button" onClick={() => copy(report.url)} className={actionRow}>
                <span className={actionIcon}>{copied ? <Check size={22} aria-hidden /> : <Copy size={22} aria-hidden />}</span>
                {copied ? "Copied" : "Copy link"}
              </button>
              {copyFailed && (
                <p role="alert" className="px-4 pb-3 text-[13px] text-warn">
                  Couldn&apos;t copy here. Press and hold the link above to copy it.
                </p>
              )}
            </li>
            <li>
              <ListingCopy key={report.reportId} payload={report.payload} url={report.url} className={actionRow} iconClassName={actionIcon} />
            </li>
            <li>
              <Link href={`/verify/${report.reportId}?print=1&from=${appraisalId}`} className={actionRow}>
                <span className={actionIcon}>
                  <FileText size={22} aria-hidden />
                </span>
                Save as PDF
              </Link>
            </li>
            <li>
              <Link href={`/verify/${report.reportId}/sticker`} className={actionRow}>
                <span className={actionIcon}>
                  <Sticker size={22} aria-hidden />
                </span>
                Window sticker
              </Link>
            </li>
            <li>
              <button type="button" onClick={() => download(report)} className={actionRow}>
                <span className={actionIcon}>
                  <FileJson size={22} aria-hidden />
                </span>
                Data file (.json)
              </button>
            </li>
            <li>
              <button type="button" onClick={create} disabled={busy} className={`${actionRow} disabled:opacity-40`}>
                <span className={actionIcon}>{busy ? <Spinner size={20} /> : <RotateCcw size={22} aria-hidden />}</span>
                {busy ? "Signing…" : "Sign again"}
              </button>
            </li>
          </ul>
          <p className="sr-only" aria-live="polite">
            {copied ? "Link copied" : ""}
          </p>
        </>
      )}
    </Panel>
  );
}
