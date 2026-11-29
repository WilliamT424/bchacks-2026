"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, PageShell, tintedButton } from "@/components/ui";
import { alertScanDone } from "@/components/scanAlert";
import { useWakeLock } from "@/components/useWakeLock";
import type { ScanResult } from "@/lib/scan/types";
import { StepList, STEPS, type StepState } from "./StepList";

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

export function DemoScan({ scenarioId }: { scenarioId: string }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [demo, setDemo] = useState<DemoScan | null>(null);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Keep the screen on from the start of a scan until it finishes or fails.
  useWakeLock(!error && done < STEPS.length);

  const retry = useCallback(() => {
    setError(null);
    setDone(0);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // True between "scanning" and a result: leaving then must not leave the appraisal saying Scanning (#134).
    let unfinished = false;

    async function run() {
      const appraisal = await api<{ userOdometerKm: number }>(`/appraisals/${id}`);
      const result = await api<DemoScan>(`/demo/scenarios/${scenarioId}/scan`);
      if (cancelled) return;
      setDemo(result);
      unfinished = true;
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
        unfinished = false;
        await api(`/appraisals/${id}/scan-status`, "PUT", {
          status: "scan_failed",
          error: { ...failure.error, step: failure.step },
        });
        throw new ApiFailure(failure.error.message, failure.error.code, failure.error.action ?? null);
      }

      // The odometer is what this dealer typed in, not the demo car's.
      const scan = { ...result.scan, odometer: { ...result.scan.odometer, userKm: appraisal.userOdometerKm } };
      unfinished = false;
      await api(`/appraisals/${id}/scan`, "PUT", scan);
      if (cancelled) return;
      setDone(STEPS.length);
      alertScanDone("success"); // issue #34
      await wait(600);
      if (!cancelled) router.replace(`/appraisal/${id}/findings`);
    }

    run().catch((err) => {
      if (cancelled) return;
      alertScanDone("failure");
      setError(asFailure(err));
    });
    return () => {
      cancelled = true;
      if (unfinished) void api(`/appraisals/${id}/scan-status`, "PUT", { status: "cancelled" }).catch(() => undefined);
    };
  }, [id, scenarioId, router, attempt]);

  const states: StepState[] = STEPS.map((_, i) => (i < done ? "done" : i === done ? (error ? "failed" : "running") : "waiting"));

  return (
    <PageShell steps={{ appraisalId: id, current: "scan" }}
      title={done === STEPS.length ? "Scan complete" : error ? "Scan stopped" : "Scanning…"}
      subtitle={demo?.notice}
      back={{ href: `/appraisal/${id}/connect`, label: "Cancel" }}
    >
      {error && (
        <ErrorState error={error} onRetry={retry}>
          <Link href={`/appraisal/${id}/connect`} className={tintedButton}>
            Choose a demo car
          </Link>
        </ErrorState>
      )}
      <StepList states={states} found={demo?.scan ? discoveries(demo.scan, done) : []} />
    </PageShell>
  );
}
