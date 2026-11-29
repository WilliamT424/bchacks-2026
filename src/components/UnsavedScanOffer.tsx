"use client";

// Offers to upload a scan that finished but never reached the server (#35). Renders nothing otherwise.
import { useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Panel, primaryButton, secondaryButton } from "@/components/ui";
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
    <Panel title="Scan not uploaded yet">
      <p className="text-sm leading-6 text-[var(--text-muted)]">
        {scan.complete ? "A finished scan" : "A partial scan"} from {new Date(scan.finishedAt).toLocaleString()} is kept on this
        phone. It never reached the server.
      </p>
      {error && (
        <div className="mt-3">
          <ErrorState error={error} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => upload(scan)} className={primaryButton}>
          {busy ? "UPLOADING..." : "UPLOAD SCAN"}
        </button>
        <button type="button" disabled={busy} onClick={discard} className={secondaryButton}>
          DISCARD
        </button>
      </div>
    </Panel>
  );
}
