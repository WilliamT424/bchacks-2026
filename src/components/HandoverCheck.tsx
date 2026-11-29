"use client";
// What a new scan shows against a signed report (issue #43). The server checks the report's signature first.
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type { HandoverComparison } from "@/lib/report/compare";
import type { ScanResult } from "@/lib/scan/types";
import { api, ApiFailure, asFailure } from "./api";
import { ErrorState, Notice, Panel, Spinner, tintedButton } from "./ui";

type Answer = { message: string; comparison: HandoverComparison | null };

export function HandoverCheck({
  reportId,
  against,
  title,
  buttonLabel,
  note,
}: {
  reportId: string;
  against: { scan: ScanResult } | { demo: true };
  title: string;
  buttonLabel: string;
  note: string;
}) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  async function compare() {
    setBusy(true);
    setError(null);
    try {
      setAnswer(await api<Answer>(`/reports/${encodeURIComponent(reportId)}/compare`, "POST", against));
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  const comparison = answer?.comparison;
  return (
    <Panel title={title} note={note} flush={!!comparison}>
      {comparison ? (
        <>
          {"demo" in against && <p className="px-4 pt-3 text-[15px] font-semibold text-warn">Demo re-scan, not a real vehicle.</p>}
          <ul className="ios-rows" aria-live="polite">
            {comparison.summary.map((line) => (
              <li key={line} className="px-4 py-3 text-[17px] leading-[22px]">
                {line}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {answer && <Notice tone="warn" role="alert">{answer.message}</Notice>}
          {error && <ErrorState error={error} />}
          <button type="button" onClick={compare} disabled={busy} className={`${tintedButton} w-full ${answer || error ? "mt-3" : ""}`}>
            {busy ? <Spinner /> : <RefreshCw size={20} aria-hidden />}
            {busy ? "Comparing…" : buttonLabel}
          </button>
        </>
      )}
    </Panel>
  );
}
