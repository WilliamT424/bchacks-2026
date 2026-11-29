"use client";

// Makes the customer's link (PLAN.md §16.6 S6 and S8). The offer math stays private unless ticked.
import { useState } from "react";
import { api, ApiFailure, asFailure } from "./api";
import { QrCode } from "./QrCode";
import { ErrorState, Panel, primaryButton, secondaryButton } from "./ui";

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
    <Panel title="Customer report" id="share">
      <p className="text-sm leading-6 text-[var(--text-muted)]">
        A plain-language report for the customer. It leaves out their name, the VIN and your notes.
      </p>
      {canShareOffer && (
        <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={showOffer}
            disabled={share !== null}
            onChange={(event) => setShowOffer(event.target.checked)}
            className="h-5 w-5 shrink-0 accent-[var(--peach)]"
          />
          Share offer math with customer
        </label>
      )}
      {error && (
        <div className="mt-3">
          <ErrorState error={error} />
        </div>
      )}
      {!share ? (
        <button type="button" onClick={create} disabled={busy} className={`${primaryButton} mt-4 w-full`}>
          {busy ? "CREATING LINK..." : "SHARE WITH CUSTOMER"}
        </button>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-4">
          <QrCode text={share.url} label="QR code that opens the customer report" />
          <p className="break-all text-center font-mono-code text-xs">{share.url}</p>
          <p className="text-sm text-[var(--text-muted)]">Works until {new Date(share.expiresAt).toLocaleDateString()}.</p>
          {/localhost|127\.0\.0\.1/.test(share.url) && (
            <p className="text-center text-sm text-[var(--warn)]">
              Another phone can&apos;t open a localhost link. Open the app by this computer&apos;s network address, then share again.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            <a href={`/r/${share.token}`} target="_blank" rel="noreferrer" className={primaryButton}>
              OPEN REPORT
            </a>
            <button type="button" onClick={() => copy(share.url)} className={secondaryButton}>
              {copied ? "COPIED" : "COPY LINK"}
            </button>
            <button type="button" onClick={() => revoke(share.token)} disabled={busy} className={secondaryButton}>
              TURN OFF LINK
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
