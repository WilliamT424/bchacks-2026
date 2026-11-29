"use client";
// The VIN on the door-jamb label, compared with the VIN from the car's computer (issue #42).

import { Camera, Trash2 } from "lucide-react";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { canReadBarcodes, vinFromPhoto } from "@/components/barcodeVin";
import { ErrorState, ghostBase, inputClass, labelClass, Notice, Panel, Spinner, tintedButton, VinDisplay } from "@/components/ui";
import type { BodyVinCheck, BodyVinSource } from "@/lib/report/bodyVin";
import { isValidBodyVin } from "@/lib/report/bodyVin";

const TONE = { match: "ok", mismatch: "warn", no_ecu_vin: "info" } as const;

export function DoorVin({ appraisalId, check, onChanged }: { appraisalId: string; check: BodyVinCheck | null; onChanged: () => void }) {
  const [vin, setVin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [unread, setUnread] = useState(false);
  // Known only in the browser, so the server render and the first client render agree.
  const [camera, setCamera] = useState(false);
  useEffect(() => setCamera(canReadBarcodes()), []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVin("");
      onChanged();
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  const save = (value: string, source: BodyVinSource) =>
    run(() => api(`/appraisals/${appraisalId}/body-vin`, "PUT", { vin: value, source }));

  async function photographed(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same photo can be picked again
    if (!file) return;
    setUnread(false);
    const found = await vinFromPhoto(file).catch(() => null);
    if (found) await save(found, "barcode");
    else setUnread(true);
  }

  function typed(event: FormEvent) {
    event.preventDefault();
    setUnread(false);
    void save(vin, "typed");
  }

  return (
    <Panel title="Door label VIN" note="A signed report includes this check. If you already signed one, sign again to add it.">
      {check ? (
        <div className="space-y-3">
          <Notice tone={TONE[check.status]} role="status">
            {check.message}
          </Notice>
          <p className="text-[15px] leading-5 text-muted">
            Door label: <VinDisplay vin={check.bodyVin} />
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => api(`/appraisals/${appraisalId}/body-vin`, "DELETE"))}
            className={`${ghostBase} text-bad -ml-3`}
          >
            {busy ? <Spinner /> : <Trash2 size={18} aria-hidden />}
            Remove
          </button>
        </div>
      ) : (
        <form onSubmit={typed} className="space-y-3">
          <p className="text-[15px] leading-5 text-muted">
            Check that the sticker inside the driver&apos;s door matches the car&apos;s computer.
          </p>
          {camera && (
            <label className={`${tintedButton} w-full cursor-pointer focus-within:outline focus-within:outline-2`}>
              <Camera size={20} aria-hidden />
              Photograph the barcode
              <input type="file" accept="image/*" capture="environment" onChange={photographed} disabled={busy} className="sr-only" />
            </label>
          )}
          {unread && <Notice tone="warn" role="alert">No VIN barcode was found in that photo. Try again closer, or type it.</Notice>}
          <label className="block">
            <span className={labelClass}>VIN on the door label</span>
            <input
              value={vin}
              onChange={(e) => setVin(e.target.value)}
              maxLength={40}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className={`${inputClass} font-mono-code tracking-wide`}
            />
          </label>
          <button type="submit" disabled={busy || !isValidBodyVin(vin)} className={`${tintedButton} w-full`}>
            {busy && <Spinner />}
            Compare
          </button>
        </form>
      )}
      {error && (
        <div className="mt-3">
          <ErrorState error={error} />
        </div>
      )}
    </Panel>
  );
}
