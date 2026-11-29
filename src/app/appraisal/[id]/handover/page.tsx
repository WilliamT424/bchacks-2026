"use client";

// The scanning phone's side of the live handover check (issue #162): a QR code for the buyer and the same
// live view the buyer sees.
import { Radio, RotateCcw, Square } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { LiveHandover } from "@/components/LiveHandover";
import { QrCode } from "@/components/QrCode";
import { ErrorState, Notice, PageShell, Panel, primaryButton, secondaryButton, Spinner } from "@/components/ui";

type Session = { sessionId: string; url: string };

export default function HandoverPage() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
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

  const start = () =>
    run(async () => {
      setSession(await api<Session>(`/appraisals/${id}/handover-session`, "POST"));
      setEnded(false);
    });
  const end = () =>
    run(async () => {
      await api(`/appraisals/${id}/handover-session`, "DELETE");
      setSession(null);
      setEnded(true);
    });

  return (
    <PageShell
      title="Handover check"
      back={{ href: `/appraisal/${id}/findings`, label: "Findings" }}
      subtitle="For handover day: you and the buyer see the same live screen, built from the signed report."
    >
      {error && <ErrorState error={error} />}
      {session ? (
        <>
          <Panel title="Buyer's phone" note="The buyer scans this with their camera. The session ends by itself after 10 minutes.">
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-md bg-white p-3">
                <QrCode text={session.url} label="QR code that opens the live handover check" />
              </div>
              <a
                href={session.url}
                target="_blank"
                rel="noreferrer"
                translate="no"
                className="max-w-full break-all text-center font-mono-code text-[13px] leading-[18px] text-accent"
              >
                {session.url}
              </a>
              {/localhost|127\.0\.0\.1/.test(session.url) && (
                <Notice tone="warn">This link only opens on this phone. For another phone to scan it, the app has to be opened at a public HTTPS address.</Notice>
              )}
            </div>
          </Panel>
          <LiveHandover key={session.sessionId} sessionId={session.sessionId} />
          <div className="flex flex-col gap-3">
            <button type="button" onClick={end} disabled={busy} className={`${secondaryButton} w-full`}>
              {busy ? <Spinner /> : <Square size={18} aria-hidden />}
              End session
            </button>
            {/* An expired session is replaced; a running one is returned unchanged. */}
            <button type="button" onClick={start} disabled={busy} className={`${secondaryButton} w-full`}>
              <RotateCcw size={18} aria-hidden />
              Start again if it expired
            </button>
          </div>
        </>
      ) : (
        <>
          {ended && <Notice role="status">Session ended. The buyer&apos;s screen no longer shows it as live.</Notice>}
          <button type="button" onClick={start} disabled={busy} className={`${primaryButton} w-full`}>
            {busy ? <Spinner /> : <Radio size={20} aria-hidden />}
            Start live check
          </button>
        </>
      )}
    </PageShell>
  );
}
