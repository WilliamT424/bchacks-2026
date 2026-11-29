"use client";

import { Bluetooth, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { dropScan, keepScan } from "@/components/unsavedScan";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";
import { AdapterHelp } from "@/components/ObdPortGuide";
import { ErrorState, IconTile, Loading, PageShell, Panel, primaryButton, tintedButton } from "@/components/ui";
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
  const scanningRef = useRef(false); // "scanning" was sent and no result or failure has followed
  // A sleeping phone can drop the Bluetooth link.
  useWakeLock(phase === "connecting" || phase === "scanning");

  useEffect(() => {
    mounted.current = true;
    if (!window.isSecureContext) setBlocked("insecure_context");
    else if (!isWebBluetoothSupported()) setBlocked("bluetooth_unsupported");
    return () => {
      mounted.current = false;
      void transportRef.current?.disconnect(); // leaving the page cancels the scan
      if (scanningRef.current) void api(`/appraisals/${id}/scan-status`, "PUT", { status: "cancelled" }).catch(() => undefined);
    };
  }, [id]);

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
      scanningRef.current = true;
      await api(`/appraisals/${id}/scan-status`, "PUT", { status: "scanning" });
      const result = await runScan({ transport, userOdometerKm: odometerKm, resume, onEvent });
      resultRef.current = result;
      scanningRef.current = false;
      if (mounted.current) await save(result);
      else if (result.complete) keepScan(id, result); // the page was left just as the scan finished
    } catch (err) {
      if (!mounted.current) return;
      scanningRef.current = false;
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
    <Link href={`/appraisal/${id}/connect`} className={tintedButton}>
      Use a demo car
    </Link>
  );
  const busy = phase === "connecting" || phase === "scanning";
  const ready = !blocked && phase === "ready" && !error;
  const partial = !blocked && phase === "partial" && !error;

  return (
    <PageShell
      steps={{ appraisalId: id, current: "scan" }}
      title={phase === "done" ? "Scan complete" : busy ? "Scanning…" : "Connect adapter"}
      back={{ href: `/appraisal/${id}/connect`, label: busy ? "Cancel" : "Back" }}
      footer={
        ready && odometerKm !== null ? (
          <button type="button" onClick={() => connectAndScan()} className={primaryButton}>
            <Bluetooth size={20} aria-hidden />
            Choose adapter
          </button>
        ) : partial ? (
          <button type="button" onClick={() => connectAndScan(resume())} className={primaryButton}>
            Reconnect and finish
          </button>
        ) : undefined
      }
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
          {ready && <UnsavedScanOffer appraisalId={id} onUploaded={() => router.replace(`/appraisal/${id}/findings`)} />}
          {ready && (
            <div>
              <Panel note="Your phone lists the adapters nearby. No need to pair it first.">
                <div className="flex items-start gap-3.5">
                  <IconTile>
                    <Bluetooth size={18} aria-hidden />
                  </IconTile>
                  <div className="min-w-0">
                    <h2 className="text-headline">Ready to connect</h2>
                    <p className="mt-1 text-[15px] leading-5 text-muted">
                      Plug in the adapter and turn the ignition on (engine running is best). This only reads from the car.
                    </p>
                  </div>
                </div>
                {odometerKm === null && <Loading label="Loading…" />}
              </Panel>
              <div className="mt-6">
                <AdapterHelp />
              </div>
            </div>
          )}
          {partial && (
            <Panel>
              <div className="flex items-start gap-3.5">
                <IconTile color="var(--warn)">
                  <TriangleAlert size={18} aria-hidden />
                </IconTile>
                <p role="alert" className="min-w-0">
                  <span className="block text-headline">The scan stopped early.</span>{" "}
                  <span className="mt-1 block text-[15px] leading-5 text-muted">What was read so far is saved.</span>
                </p>
              </div>
              <Link href={`/appraisal/${id}/findings`} className={`${tintedButton} mt-4 w-full`}>
                See partial results
              </Link>
            </Panel>
          )}
          {phase !== "ready" || error ? <StepList states={states} found={found} /> : null}
        </>
      )}
    </PageShell>
  );
}
