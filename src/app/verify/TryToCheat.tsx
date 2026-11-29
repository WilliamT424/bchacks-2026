"use client";

// "Try to cheat it": the visitor edits a signed demo report and watches the check fail. Demo data only.
import { Car, FileText, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { CodeChip, ErrorState, ghostButton, inputClass, labelClass, Panel, Spinner, tintedButton } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import type { SignedReportPayload } from "@/lib/report/payload";
import { editedPayload, originalEdits, reportCodes, type Edits } from "./cheat";

type SignedCopy = { payload: SignedReportPayload; signature: string; kid: string };

// Bring a new verdict into view on a phone, where it can land below the fold.
export function reveal(el: HTMLElement | null) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}

export function TryToCheat() {
  const [copy, setCopy] = useState<SignedCopy | null>(null);
  const [edits, setEdits] = useState<Edits | null>(null);
  const [result, setResult] = useState<Verdict | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const verdictRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result || error) reveal(verdictRef.current);
  }, [result, error]);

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
    <div className="space-y-3">
      <Panel title="Try to cheat it" flush>
        <div className="p-4">
          <p className="text-[15px] leading-5 text-muted">
            Take a signed report of a demo car, change it the way a seller might, then check it. Demo data only.
          </p>
          {!copy || !edits ? (
            <button type="button" disabled={busy} onClick={load} className={`${tintedButton} mt-4 w-full`}>
              {busy ? <Spinner /> : <FileText size={20} aria-hidden />}
              Load the demo report
            </button>
          ) : (
            <div className="mt-4 flex items-center gap-3.5 rounded-md bg-surface-2 px-4 py-3">
              <Car size={22} aria-hidden className="shrink-0 text-muted" />
              <div className="min-w-0">
                {copy.payload.vehicle && (
                  <p className="text-headline">
                    {copy.payload.vehicle.year} {copy.payload.vehicle.make} {copy.payload.vehicle.model}
                  </p>
                )}
                <p className="font-mono-code text-[13px] leading-[18px] text-muted">VIN {copy.payload.vinFromEcu ?? "not reported"}</p>
              </div>
            </div>
          )}
        </div>

        {copy && edits && (
          <>
            <div className="px-4 pb-2">
              <label className={labelClass} htmlFor="cheat-odometer">
                Odometer (km)
              </label>
              <input
                id="cheat-odometer"
                inputMode="numeric"
                value={edits.odometer}
                onChange={(event) => change({ ...edits, odometer: event.target.value.replace(/\D/g, "").slice(0, 7) })}
                className={`${inputClass} tnum`}
              />
            </div>

            <p className="mt-4 px-5 text-[15px] font-semibold">Fault codes</p>
            {reportCodes(copy.payload).length === 0 && <p className="px-5 pt-1 text-[15px] text-muted">This report has none.</p>}
            <ul className="ios-rows">
              {reportCodes(copy.payload).map((code) => (
                <li key={code}>
                  <label className="flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-2 text-[17px] transition-colors hover:bg-fill">
                    <input
                      type="checkbox"
                      className="h-[22px] w-[22px] shrink-0 accent-[var(--accent-fill)]"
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
                    Erase <CodeChip code={code} />
                  </label>
                </li>
              ))}
            </ul>

            <div className="flex gap-3 p-4">
              <button type="button" disabled={busy || !edits.odometer} onClick={check} className={`${tintedButton} flex-1`}>
                {busy && <Spinner />}
                Check my copy
              </button>
              <button type="button" disabled={busy} onClick={() => change(originalEdits(copy.payload))} className={ghostButton}>
                <RotateCcw size={18} aria-hidden />
                Reset
              </button>
            </div>
          </>
        )}
      </Panel>

      <div ref={verdictRef} aria-live="polite" className="scroll-mb-4 empty:hidden">
        {error && <ErrorState error={error} />}
        {result && <VerifyBanner verdict={result} />}
      </div>
    </div>
  );
}
