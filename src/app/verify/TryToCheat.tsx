"use client";

// "Try to cheat it": the visitor edits a signed demo report and watches the check fail. Demo data only.
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Panel, primaryButton, secondaryButton } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import type { SignedReportPayload } from "@/lib/report/payload";
import { editedPayload, originalEdits, reportCodes, type Edits } from "./cheat";

type SignedCopy = { payload: SignedReportPayload; signature: string; kid: string };

export function TryToCheat() {
  const [copy, setCopy] = useState<SignedCopy | null>(null);
  const [edits, setEdits] = useState<Edits | null>(null);
  const [result, setResult] = useState<Verdict | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(asFailure(err));
    }
    setBusy(false);
  }

  const load = () =>
    run(async () => {
      const { valid } = await api<{ valid: SignedCopy }>("/demo/report-examples", "POST", {});
      setCopy(valid);
      setEdits(originalEdits(valid.payload));
      setResult(null);
    });

  const check = () =>
    run(async () => {
      if (!copy || !edits) return;
      const body = { ...copy, payload: editedPayload(copy.payload, edits) };
      setResult(await api<Verdict>("/reports/verify", "POST", body));
    });

  function change(next: Edits) {
    setEdits(next);
    setResult(null); // an old verdict must not sit next to new edits
  }

  return (
    <Panel title="Try to cheat it">
      <p className="text-sm text-[var(--text-muted)]">
        Take a signed report of a demo car, change it the way a seller might, then check it. Demo data only.
      </p>

      {!copy || !edits ? (
        <button type="button" disabled={busy} onClick={load} className={`${primaryButton} mt-3 w-full`}>
          Load the demo report
        </button>
      ) : (
        <>
          <p className="mt-3 font-mono-code text-xs">
            {copy.payload.vehicle
              ? `${copy.payload.vehicle.year} ${copy.payload.vehicle.make} ${copy.payload.vehicle.model} · `
              : ""}
            VIN {copy.payload.vinFromEcu ?? "not reported"}
          </p>

          <label className="mt-3 block text-sm font-semibold" htmlFor="cheat-odometer">
            Odometer (km)
          </label>
          <input
            id="cheat-odometer"
            inputMode="numeric"
            value={edits.odometer}
            onChange={(event) => change({ ...edits, odometer: event.target.value.replace(/\D/g, "").slice(0, 7) })}
            className="mt-1 min-h-11 w-full border border-[var(--border)] bg-[var(--bg)] px-3 font-mono-code text-sm"
          />

          <p className="mt-3 text-sm font-semibold">Fault codes</p>
          {reportCodes(copy.payload).length === 0 && <p className="text-sm text-[var(--text-muted)]">This report has none.</p>}
          <ul>
            {reportCodes(copy.payload).map((code) => (
              <li key={code}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0"
                    checked={edits.removedCodes.includes(code)}
                    onChange={(event) =>
                      change({
                        ...edits,
                        removedCodes: event.target.checked
                          ? [...edits.removedCodes, code]
                          : edits.removedCodes.filter((c) => c !== code),
                      })
                    }
                  />
                  Erase <span className="font-mono-code font-bold">{code}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" disabled={busy || !edits.odometer} onClick={check} className={primaryButton}>
              Check my copy
            </button>
            <button type="button" disabled={busy} onClick={() => change(originalEdits(copy.payload))} className={secondaryButton}>
              Reset
            </button>
          </div>
        </>
      )}

      <div aria-live="polite" className="mt-3">
        {error && <ErrorState error={error} />}
        {result && <VerifyBanner verdict={result} />}
      </div>
    </Panel>
  );
}
