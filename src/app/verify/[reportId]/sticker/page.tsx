"use client";

// Printable window sticker (issue #48): one page with the vehicle, scan date, a QR code to the live
// verify page and one neutral line. Shown only for a report that passes the server's signature check.
import { Printer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { QrCode } from "@/components/QrCode";
import { ErrorState, Loading, Notice, primaryButton, secondaryButton } from "@/components/ui";
import { SignedReportPayloadSchema } from "@/lib/report/payload";
import { stickerView, type Sticker } from "./stickerView";

type ServerCheck = { status: string; report?: { payload: unknown } };

type State = { sticker: Sticker; url: string } | { refused: true };

export default function StickerPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<ServerCheck>(`/reports/${encodeURIComponent(reportId)}/verify`)
      .then((check) => {
        const parsed = SignedReportPayloadSchema.safeParse(check.report?.payload);
        if (check.status !== "verified" || !parsed.success) return setState({ refused: true });
        setState({ sticker: stickerView(parsed.data), url: `${window.location.origin}/verify/${encodeURIComponent(reportId)}` });
      })
      .catch((err) => setError(asFailure(err)));
  }, [reportId]);

  useEffect(load, [load]);

  return (
    <div className="report-light min-h-screen bg-bg px-4 pb-12 pt-6 text-fg print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-[720px] space-y-6">
        <div className="space-y-3 print:hidden">
          <Link href={`/verify/${encodeURIComponent(reportId)}`} className="text-info underline">
            Back to the report check
          </Link>
          <h1 className="text-[32px] font-bold leading-tight tracking-tight">Window sticker</h1>
          <p className="text-[15px] text-muted">One page for the car window. Shoppers scan the code to check the signed report themselves.</p>
        </div>

        {error && <ErrorState error={error} onRetry={load} />}
        {!state && !error && <Loading label="Checking the signature…" />}
        {state && "refused" in state && (
          <Notice tone="bad">This report did not pass the signature check, so there is no sticker to print.</Notice>
        )}
        {state && "sticker" in state && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 print:hidden">
              <button type="button" onClick={() => window.print()} className={primaryButton}>
                <Printer size={18} aria-hidden />
                Print sticker
              </button>
              <Link href={`/verify/${encodeURIComponent(reportId)}`} className={secondaryButton}>
                Open the full report
              </Link>
            </div>
            <StickerCard sticker={state.sticker} url={state.url} />
          </>
        )}
      </div>
    </div>
  );
}

function StickerCard({ sticker, url }: { sticker: Sticker; url: string }) {
  return (
    <article className="flex break-inside-avoid flex-col items-center gap-4 rounded-lg border-2 border-black bg-white p-6 text-center text-black print:!mt-0 print:min-h-[85vh] print:justify-center print:rounded-none print:border-4">
      {sticker.demo && (
        <p className="w-full border-2 border-black px-3 py-2 text-lg font-bold uppercase">Demo data: not a real vehicle</p>
      )}
      <p className="text-sm font-semibold uppercase tracking-wide">Vehicle scan report</p>
      <h2 className="text-3xl font-bold leading-tight sm:text-4xl">{sticker.vehicle}</h2>
      {sticker.vin && (
        <p translate="no" className="font-mono-code text-lg">
          VIN {sticker.vin}
        </p>
      )}
      <p className="text-lg">Scanned {sticker.scanned}</p>
      <QrCode text={url} label="QR code that opens the signed report check" />
      <p className="max-w-md text-lg leading-snug">{sticker.line}</p>
      <p translate="no" className="max-w-full break-all font-mono-code text-xs">
        {url}
      </p>
      <p className="max-w-md text-xs">A scan reads what the car&apos;s computer reports. It is not a mechanical inspection.</p>
    </article>
  );
}
