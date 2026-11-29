"use client";

// Offers to upload a scan that finished but never reached the server (#35). Renders nothing otherwise.
import { CloudUpload } from "lucide-react";
import { useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, ghostBase, IconTile, Panel, Spinner, tintedButton } from "@/components/ui";
import { dropScan, keptScan } from "@/components/unsavedScan";
import type { ScanResult } from "@/lib/scan/types";

type Stored = { userOdometerKm: number; scan: ScanResult | null };

export function UnsavedScanOffer({ appraisalId, onUploaded }: { appraisalId: string; onUploaded: () => void }) {
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const kept = keptScan(appraisalId);
    if (!kept) return;
    api<Stored>(`/appraisals/${appraisalId}`)
      .then(({ scan: saved }) => {
        // The server already has this scan or a newer one (the upload worked but its answer was lost,
        // or the car was scanned again): uploading the old copy would overwrite it.
        if (saved && Date.parse(saved.finishedAt) >= Date.parse(kept.finishedAt)) dropScan(appraisalId);
        else if (!cancelled) setScan(kept);
      })
      .catch((err) => {
        if (asFailure(err).code === "not_found") dropScan(appraisalId);
        else if (!cancelled) setScan(kept); // still offline: the offer stands
      });
    return () => {
      cancelled = true;
    };
  }, [appraisalId]);

  if (!scan) return null;

  async function upload(kept: ScanResult) {
    setBusy(true);
    setError(null);
    try {
      // The odometer may have been corrected since the scan.
      const { userOdometerKm } = await api<Stored>(`/appraisals/${appraisalId}`);
      await api(`/appraisals/${appraisalId}/scan`, "PUT", { ...kept, odometer: { ...kept.odometer, userKm: userOdometerKm } });
      dropScan(appraisalId);
      setScan(null);
      onUploaded();
    } catch (err) {
      setError(asFailure(err));
    }
    setBusy(false);
  }

  function discard() {
    if (!window.confirm("Delete the scan kept on this phone? The car would need to be scanned again.")) return;
    dropScan(appraisalId);
    setScan(null);
  }

  return (
    <Panel>
      <div className="flex items-start gap-3.5">
        <IconTile color="var(--warn)">
          <CloudUpload size={18} aria-hidden />
        </IconTile>
        <div className="min-w-0">
          <h2 className="text-headline">Scan not uploaded yet</h2>
          <p className="mt-1 text-[15px] leading-5 text-muted">
            {scan.complete ? "A finished scan" : "A partial scan"} from {new Date(scan.finishedAt).toLocaleString()} is kept on this
            phone. It never reached the server.
          </p>
        </div>
      </div>
      {error && (
        <div className="mt-4 [&>div]:rounded-md [&>div]:bg-surface-2">
          <ErrorState error={error} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => upload(scan)} className={`${tintedButton} flex-1`}>
          {busy && <Spinner />}
          {busy ? "Uploading…" : "Upload scan"}
        </button>
        <button type="button" disabled={busy} onClick={discard} className={`${ghostBase} min-h-[50px] px-5 text-bad`}>
          Discard
        </button>
      </div>
    </Panel>
  );
}
