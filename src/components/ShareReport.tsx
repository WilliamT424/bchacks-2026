"use client";

// Makes the customer's link (PLAN.md §16.6 S6 and S8). The offer math stays private unless ticked.
import { Check, Copy, ExternalLink, Link2Off, Share2 } from "lucide-react";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "./api";
import { QrCode } from "./QrCode";
import { ShareLinkButton } from "./ShareLinkButton";
import { ErrorState, Notice, Panel, primaryButton, secondaryButton, Spinner } from "./ui";

type Share = { url: string; token: string; expiresAt: string };

export function ShareReport({ appraisalId, canShareOffer = false }: { appraisalId: string; canShareOffer?: boolean }) {
  const [showOffer, setShowOffer] = useState(false);
  const [share, setShare] = useState<Share | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  const create = () =>
    run(async () => {
      setCopied(false);
      setShare(await api<Share>(`/appraisals/${appraisalId}/share`, "POST", { showOffer: canShareOffer && showOffer }));
    });

  const revoke = (token: string) =>
    run(async () => {
      await api(`/share/${token}`, "DELETE");
      setShare(null);
    });

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false); // no clipboard over plain http; the link is on screen to copy by hand
    }
  }

  return (
    <Panel title="Customer report" note="A plain-language report for the customer. It leaves out their name, the VIN and your notes.">
      {error && (
        <div className="mb-4">
          <ErrorState error={error} />
        </div>
      )}
      {!share ? (
        <>
          {canShareOffer && (
            <label className="mb-3 flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
              <input
                type="checkbox"
                checked={showOffer}
                onChange={(event) => setShowOffer(event.target.checked)}
                className="h-5 w-5 shrink-0 accent-[var(--peach)]"
              />
              Share offer math with customer
            </label>
          )}
          <button type="button" onClick={create} disabled={busy} className={`${primaryButton} w-full`}>
            {busy ? <Spinner /> : <Share2 size={20} aria-hidden />}
            {busy ? "Creating link…" : "Share with customer"}
          </button>
        </>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-md bg-white p-3 shadow-card">
            <QrCode text={share.url} label="QR code that opens the customer report" />
          </div>
          <p translate="no" className="max-w-full break-all text-center font-mono-code text-[13px] text-muted">
            {share.url}
          </p>
          <p className="text-[15px] text-muted">
            Works until {new Date(share.expiresAt).toLocaleDateString()}
            {canShareOffer && (showOffer ? ", with the offer math." : ", without the offer math.")}
          </p>
          {/localhost|127\.0\.0\.1/.test(share.url) && (
            <Notice tone="warn">
              Another phone can&apos;t open a localhost link. Open the app by this computer&apos;s network address, then share again.
            </Notice>
          )}
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <a href={`/r/${share.token}`} target="_blank" rel="noreferrer" className={primaryButton}>
              <ExternalLink size={18} aria-hidden />
              Open report
            </a>
            <button type="button" onClick={() => copy(share.url)} className={secondaryButton}>
              {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <ShareLinkButton url={share.url} title="Your car's scan report" text="Here is the report from your car's trade-in scan:" />
            <button type="button" onClick={() => revoke(share.token)} disabled={busy} className={secondaryButton}>
              <Link2Off size={18} aria-hidden />
              Turn off link
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            {copied ? "Link copied" : ""}
          </p>
        </div>
      )}
    </Panel>
  );
}
