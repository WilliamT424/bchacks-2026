"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Loading, PageShell, Panel, secondaryButton } from "@/components/ui";
import { useWakeLock } from "@/components/useWakeLock";
import type { ScanResult } from "@/lib/scan/types";

// The visible steps of PLAN.md §10.1, with the ids a scan failure reports.
const STEPS = [
  ["connect", "Connect adapter"],
  ["handshake", "Talk to the car"],
  ["vin", "Read VIN"],
  ["mil", "Warning light & codes"],
  ["readiness", "Self-tests"],
  ["history", "Reset history"],
  ["freeze", "Snapshot when fault happened"],
  ["live", "Live data"],
  ["enrich", "Vehicle & recalls"],
] as const;

const STEP_MS = 450;

type DemoScan = {
  notice: string;
  scan: ScanResult | null;
  failure: { step: string; error: { code: string; message: string; action?: string } } | null;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function discoveries(scan: ScanResult, done: number): string[] {
  const found: string[] = [];
  if (done >= 2 && scan.adapter.protocolLabel) found.push(`Protocol: ${scan.adapter.protocolLabel}`);
  if (done >= 2 && scan.adapter.voltage !== null) found.push(`Battery ${scan.adapter.voltage} V`);
  if (done >= 3 && scan.vin.value) found.push(`VIN ${scan.vin.value}`);
  if (done >= 4) found.push(`${scan.dtcs.length} code${scan.dtcs.length === 1 ? "" : "s"} found`);
  return found;
}

function Scan() {
  const { id } = useParams<{ id: string }>();
  const scenarioId = useSearchParams().get("demo");
  const router = useRouter();
  const [demo, setDemo] = useState<DemoScan | null>(null);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Keep the screen on from the start of a scan until it finishes or fails.
  useWakeLock(Boolean(scenarioId) && !error && done < STEPS.length);

  const retry = useCallback(() => {
    setError(null);
    setDone(0);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!scenarioId) return;
    let cancelled = false;

    async function run() {
      const appraisal = await api<{ userOdometerKm: number }>(`/appraisals/${id}`);
      const result = await api<DemoScan>(`/demo/scenarios/${scenarioId}/scan`);
      if (cancelled) return;
      setDemo(result);
      await api(`/appraisals/${id}/scan-status`, "PUT", { status: "scanning" });

      for (let i = 0; i < STEPS.length - 1; i++) {
        if (cancelled) return;
        if (result.failure && STEPS[i][0] === result.failure.step) break;
        await wait(STEP_MS);
        if (cancelled) return;
        setDone(i + 1);
      }

      if (!result.scan) {
        const failure = result.failure!;
        await api(`/appraisals/${id}/scan-status`, "PUT", {
          status: "scan_failed",
          error: { ...failure.error, step: failure.step },
        });
        throw new ApiFailure(failure.error.message, failure.error.code, failure.error.action ?? null);
      }

      // The odometer is what this dealer typed in, not the demo car's.
      const scan = { ...result.scan, odometer: { ...result.scan.odometer, userKm: appraisal.userOdometerKm } };
      await api(`/appraisals/${id}/scan`, "PUT", scan);
      if (cancelled) return;
      setDone(STEPS.length);
      await wait(600);
      if (!cancelled) router.replace(`/appraisal/${id}/findings`);
    }

    run().catch((err) => !cancelled && setError(asFailure(err)));
    return () => {
      cancelled = true;
    };
  }, [id, scenarioId, router, attempt]);

  const pickDemo = (
    <Link href={`/appraisal/${id}/connect`} className={secondaryButton}>
      CHOOSE A DEMO CAR
    </Link>
  );

  if (!scenarioId) {
    return (
      <PageShell eyebrow="SCAN" title="NOTHING TO SCAN" back={{ href: "/", label: "HOME" }}>
        {pickDemo}
      </PageShell>
    );
  }

  const total = STEPS.length;
  const count = String(Math.min(done + 1, total)).padStart(2, "0");

  return (
    <PageShell eyebrow="DEMO SCAN" title={done === total ? "SCAN COMPLETE" : "SCANNING"} back={{ href: `/appraisal/${id}/connect`, label: "CANCEL" }}>
      {demo && <p className="text-sm text-[var(--text-muted)]">{demo.notice}</p>}
      {error && (
        <ErrorState error={error} onRetry={retry}>
          {pickDemo}
        </ErrorState>
      )}
      <Panel>
        <p className="font-silkscreen text-3xl text-[var(--peach)]" aria-live="polite">
          {count}/{String(total).padStart(2, "0")}
        </p>
        <ol className="mt-4 space-y-3">
          {STEPS.map(([step, label], i) => {
            const state = i < done ? "done" : i === done ? (error ? "failed" : "running") : "waiting";
            return (
              <li key={step} className="flex items-center gap-3 text-sm">
                <span
                  aria-hidden
                  className={`flex h-5 w-5 items-center justify-center font-bold ${
                    state === "done" ? "text-[var(--ok)]" : state === "failed" ? "text-[var(--bad)]" : "text-[var(--text-faint)]"
                  }`}
                >
                  {state === "done" ? "✓" : state === "failed" ? "✕" : state === "running" ? <span className="h-3 w-3 animate-spin border-2 border-[var(--peach)] border-t-transparent" /> : "·"}
                </span>
                <span className={state === "waiting" ? "text-[var(--text-faint)]" : ""}>{label}</span>
                <span className="sr-only">{state}</span>
              </li>
            );
          })}
        </ol>
      </Panel>
      {demo?.scan && (
        <ul className="flex flex-wrap gap-2">
          {discoveries(demo.scan, done).map((text) => (
            <li key={text} className="border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono-code text-xs">
              {text}
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}

export default function ScanPage() {
  return (
    <Suspense fallback={<Loading label="STARTING SCAN..." />}>
      <Scan />
    </Suspense>
  );
}
