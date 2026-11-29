"use client";

// Makes the customer's link (PLAN.md §16.6 S6 and S8). The offer math stays private unless ticked.
import { Check, Copy, ExternalLink, Link2Off, Share2, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "./api";
import { handedOver } from "./kiosk";
import { QrCode } from "./QrCode";
import { ErrorState, IconTile, Loading, Notice, Panel, secondaryButton, Spinner, tintedButton } from "./ui";

// An action row in an inset list: label with its icon, like the actions on an iOS contact card.
const actionRow =
  "flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left text-[17px] transition-colors hover:bg-fill active:bg-surface-2 disabled:opacity-40";
const actionIcon = "flex w-[30px] shrink-0 justify-center";

type Share = { url: string; token: string; expiresAt: string; showOffer?: boolean };

export function ShareReport({ appraisalId, canShareOffer = false }: { appraisalId: string; canShareOffer?: boolean }) {
  const [showOffer, setShowOffer] = useState(false);
  // undefined until the server has said whether a link is already open.
  const [share, setShare] = useState<Share | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  // Turning a link off can't be undone, so it takes a second tap (#104).
  const [confirming, setConfirming] = useState(false);
  const [revoked, setRevoked] = useState(false);

  const load = useCallback(async () => {
    const { share: open } = await api<{ share: Share | null }>(`/appraisals/${appraisalId}/share`);
    setShare(open);
    if (open) setShowOffer(Boolean(open.showOffer));
  }, [appraisalId]);

  useEffect(() => {
    // Sharing still works if the lookup failed.
    load().catch(() => setShare(null));
  }, [load]);

  // The step bar links to #share, but this panel only appears once the page has loaded, after the browser looked.
  // It scrolls once the panel knows its height.
  const loaded = share !== undefined;
  useEffect(() => {
    if (loaded && window.location.hash === "#share") document.getElementById("share")?.scrollIntoView();
  }, [loaded]);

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
      setRevoked(false);
      const offer = canShareOffer && showOffer;
      const created = await api<Share>(`/appraisals/${appraisalId}/share`, "POST", { showOffer: offer });
      setShare({ ...created, showOffer: offer });
      handedOver();
    });

  const revoke = (token: string) =>
    run(async () => {
      await api(`/share/${token}`, "DELETE");
      setConfirming(false);
      setRevoked(true);
      // An older link may still be open: show it, so it can be turned off too.
      await load();
    });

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

  return (
    <Panel
      title="Customer report"
      id="share"
      flush={!!share}
      note="A plain-language report for the customer. It leaves out their name, the VIN and your notes."
    >
      {error && (
        <div className={share ? "p-4 pb-0" : "mb-4"}>
          <ErrorState error={error} />
        </div>
      )}
      {revoked && (
        <div role="status" className={share ? "p-4 pb-0" : "mb-4"}>
          <Notice tone="ok">Link turned off. The old link no longer opens.</Notice>
        </div>
      )}
      {share === undefined ? (
        <Loading label="Checking for a link…" />
      ) : !share ? (
        <>
          <div className="flex items-center gap-3.5">
            <IconTile color="var(--surface-3)">
              <Users size={18} aria-hidden />
            </IconTile>
            <div className="min-w-0">
              <p className="text-headline">Not shared yet</p>
              <p className="text-[15px] leading-5 text-muted">Make a link and QR code the customer can open on their phone.</p>
            </div>
          </div>
          {canShareOffer && (
            <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[17px]">
              Share offer math with customer
              <input
                type="checkbox"
                role="switch"
                checked={showOffer}
                onChange={(event) => setShowOffer(event.target.checked)}
                className="ios-switch"
              />
            </label>
          )}
          <button type="button" onClick={create} disabled={busy} className={`${tintedButton} mt-4 w-full`}>
            {busy ? <Spinner /> : <Share2 size={20} aria-hidden />}
            {busy ? "Creating link…" : "Share with customer"}
          </button>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-3 px-4 pb-4 pt-5">
            <div className="rounded-md bg-white p-3">
              <QrCode text={share.url} label="QR code that opens the customer report" />
            </div>
            <p className="text-center text-[15px] leading-5 text-muted">
              Works until {new Date(share.expiresAt).toLocaleDateString()}
              {canShareOffer && (share.showOffer ? ", with the offer math." : ", without the offer math.")}
            </p>
            <p translate="no" className="max-w-full break-all text-center font-mono-code text-[13px] leading-[18px] text-muted">
              {share.url}
            </p>
            {/localhost|127\.0\.0\.1/.test(share.url) && (
              <Notice tone="warn">
                Another phone can&apos;t open a localhost link. Open the app by this computer&apos;s network address, then share again.
              </Notice>
            )}
          </div>
          <div className="ml-4 h-[0.5px] bg-separator" />
          <ul className="ios-rows ios-rows-icons">
            <li>
              <a href={`/r/${share.token}`} target="_blank" rel="noreferrer" className={`${actionRow} text-accent`}>
                <span className={actionIcon}>
                  <ExternalLink size={22} aria-hidden />
                </span>
                Open report
              </a>
            </li>
            <li>
              <button type="button" onClick={() => copy(share.url)} className={`${actionRow} text-accent`}>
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
              {confirming ? (
                <div className="px-4 py-3">
                  <p className="text-[15px] leading-5 text-muted">The customer&apos;s link and QR code will stop opening. This can&apos;t be undone.</p>
                  <div className="mt-3 flex gap-3">
                    <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={`${secondaryButton} flex-1 px-3`}>
                      Keep link
                    </button>
                    <button type="button" onClick={() => revoke(share.token)} disabled={busy} className={`${secondaryButton} flex-1 px-3 !text-bad`}>
                      {busy && <Spinner />}
                      Turn off
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} className={`${actionRow} text-bad`}>
                  <span className={actionIcon}>
                    <Link2Off size={22} aria-hidden />
                  </span>
                  Turn off link
                </button>
              )}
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
