"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { dropScan, keepScan } from "@/components/unsavedScan";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";
import { ErrorState, Loading, PageShell, Panel, primaryButton, secondaryButton } from "@/components/ui";
import { alertScanDone } from "@/components/scanAlert";
import { useWakeLock } from "@/components/useWakeLock";
import { ERROR_CATALOG, scanErrorFor } from "@/lib/errors/catalog";
import { DEFAULT_BLE_SERVICES, isWebBluetoothSupported, WebBluetoothTransport } from "@/lib/obd/transports/webbluetooth";
import { runScan, ScanFailedError, type ScanEvent } from "@/lib/scan/orchestrator";
import type { ScanResult } from "@/lib/scan/types";
import { StepList, STEPS, type StepState } from "./StepList";

type Phase = "ready" | "connecting" | "scanning" | "partial" | "done";

const WAITING: StepState[] = STEPS.map(() => "waiting");

export function BluetoothScan({ extraServices }: { extraServices: Array<number | string> }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [odometerKm, setOdometerKm] = useState<number | null>(null);
  const [blocked, setBlocked] = useState<"insecure_context" | "bluetooth_unsupported" | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [states, setStates] = useState<StepState[]>(WAITING);
  const [found, setFound] = useState<string[]>([]);
  const [error, setError] = useState<ApiFailure | null>(null);
  const transportRef = useRef<WebBluetoothTransport | null>(null);
  const resultRef = useRef<ScanResult | null>(null); // the latest scan, kept for resume and re-save
  const unsavedRef = useRef(false);
  const mounted = useRef(true);
  // A sleeping phone can drop the Bluetooth link.
  useWakeLock(phase === "connecting" || phase === "scanning");

  useEffect(() => {
    mounted.current = true;
    if (!window.isSecureContext) setBlocked("insecure_context");
    else if (!isWebBluetoothSupported()) setBlocked("bluetooth_unsupported");
    return () => {
      mounted.current = false;
      void transportRef.current?.disconnect(); // leaving the page cancels the scan
    };
  }, []);

  useEffect(() => {
    api<{ userOdometerKm: number }>(`/appraisals/${id}`)
      .then((appraisal) => setOdometerKm(appraisal.userOdometerKm))
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  const setStep = (step: string, state: StepState) =>
    setStates((current) => current.map((old, i) => (STEPS[i][0] === step ? state : old)));

  function onEvent({ step, status, detail }: ScanEvent) {
    setStep(step, status);
    if (status === "done" && detail) setFound((current) => (current.includes(detail) ? current : [...current, detail]));
  }

  async function save(result: ScanResult) {
    setStep("enrich", "running");
    unsavedRef.current = true;
    keepScan(id, result); // survives a reload until the server has it (#35)
    await api(`/appraisals/${id}/scan`, "PUT", result);
    dropScan(id);
    unsavedRef.current = false;
    setStep("enrich", "done");
    if (!mounted.current) return;
    // Buzz so the appraiser walking around the car knows it's done (issue #34).
    alertScanDone(result.complete ? "success" : "partial");
    if (result.complete) {
      setPhase("done");
      router.replace(`/appraisal/${id}/findings`);
    } else {
      setPhase("partial");
    }
  }

  // Must run straight from a tap: the browser only shows its device list for one.
  async function connectAndScan(resume?: ScanResult) {
    if (odometerKm === null) return;
    setError(null);
    setFound([]);
    setStates(WAITING);
    setStep("connect", "running");
    setPhase("connecting");

    await transportRef.current?.disconnect();
    const transport = new WebBluetoothTransport({ services: [...DEFAULT_BLE_SERVICES, ...extraServices] });
    transportRef.current = transport;

    try {
      await transport.connect();
      setPhase("scanning");
      await api(`/appraisals/${id}/scan-status`, "PUT", { status: "scanning" });
      const result = await runScan({ transport, userOdometerKm: odometerKm, resume, onEvent });
      resultRef.current = result;
      if (mounted.current) await save(result);
      else if (result.complete) keepScan(id, result); // the page was left just as the scan finished
    } catch (err) {
      if (!mounted.current) return;
      await showFailure(err);
    } finally {
      await transport.disconnect();
    }
  }

  async function showFailure(err: unknown) {
    setStates((current) => current.map((state) => (state === "running" ? "failed" : state)));
    setPhase(resume() ? "partial" : "ready");
    if (err instanceof ApiFailure) {
      alertScanDone("failure");
      return setError(err);
    }
    const failure = err instanceof ScanFailedError ? { code: err.code, message: err.message, action: err.action, step: err.step } : scanErrorFor(err);
    setError(new ApiFailure(failure.message, failure.code, failure.action));
    if (failure.code !== "picker_cancelled") {
      // Not when the user closed the device list themselves: they're looking at the screen.
      alertScanDone("failure");
      await api(`/appraisals/${id}/scan-status`, "PUT", { status: "scan_failed", error: failure }).catch(() => undefined);
    }
  }

  const resume = () => (resultRef.current && !resultRef.current.complete ? resultRef.current : undefined);

  function retry() {
    // A finished scan that didn't reach the server only needs saving again.
    if (unsavedRef.current && resultRef.current) {
      setError(null);
      save(resultRef.current).catch(showFailure);
    } else {
      void connectAndScan(resume());
    }
  }

  const demoCars = (
    <Link href={`/appraisal/${id}/connect`} className={secondaryButton}>
      Use a demo car
    </Link>
  );
  const busy = phase === "connecting" || phase === "scanning";

  return (
    <PageShell steps={{ appraisalId: id, current: "scan" }}
      title={phase === "done" ? "Scan complete" : busy ? "Scanning…" : "Connect adapter"}
      back={{ href: `/appraisal/${id}/connect`, label: busy ? "Cancel" : "Back" }}
    >
      {blocked ? (
        <ErrorState error={new ApiFailure(ERROR_CATALOG[blocked].message, blocked, ERROR_CATALOG[blocked].action)}>
          {demoCars}
        </ErrorState>
      ) : (
        <>
          {error && (
            <ErrorState error={error} onRetry={odometerKm === null ? undefined : retry}>
              {demoCars}
            </ErrorState>
          )}
          {phase === "ready" && !error && (
            <UnsavedScanOffer appraisalId={id} onUploaded={() => router.replace(`/appraisal/${id}/findings`)} />
          )}
          {phase === "ready" && !error && (
            <Panel>
              <p className="text-[15px] leading-6 text-muted">
                Plug in the adapter and turn the ignition on (engine running is best). This only reads from the car.
              </p>
              {odometerKm === null ? (
                <Loading label="Loading…" />
              ) : (
                <button type="button" onClick={() => connectAndScan()} className={`${primaryButton} mt-4 w-full`}>
                  Choose adapter
                </button>
              )}
            </Panel>
          )}
          {phase === "partial" && !error && (
            <Panel>
              <p role="alert" className="font-semibold">
                The scan stopped early. What was read so far is saved.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={() => connectAndScan(resume())} className={primaryButton}>
                  Reconnect and finish
                </button>
                <Link href={`/appraisal/${id}/findings`} className={secondaryButton}>
                  See partial results
                </Link>
              </div>
            </Panel>
          )}
          {phase !== "ready" || error ? <StepList states={states} found={found} /> : null}
        </>
      )}
    </PageShell>
  );
}
