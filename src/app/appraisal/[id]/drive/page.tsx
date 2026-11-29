"use client";

// Test-drive recorder: start, stop and read the results. Only the demo cars' scripted drives work so far;
// recording a real car waits for the Bluetooth connection. Results are not saved.
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { speedText, tempText } from "@/components/format";
import { ErrorState, Loading, PageShell, Panel, primaryButton, Stat } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { demoDriveForVin, recordDemoDrive } from "@/lib/drive/demoRun";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";
import type { Units } from "@/lib/rules/types";
import type { DemoDrive } from "@/lib/sim/drives";
import { DriveResults } from "./DriveResults";

const SPEED = 30;

const clockText = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

function Recorder({ drive, units }: { drive: DemoDrive; units: Units }) {
  const [recording, setRecording] = useState(false);
  const [sample, setSample] = useState<DriveSample | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [result, setResult] = useState<DriveRecording | null>(null);
  const [failed, setFailed] = useState(false);
  const controller = useRef<AbortController | null>(null);

  // Leaving the page stops the recording.
  useEffect(() => () => controller.current?.abort(), []);

  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setRecording(true);
    setSample(null);
    setCodes([]);
    setResult(null);
    setFailed(false);
    try {
      const done = await recordDemoDrive(drive, {
        speed: SPEED,
        signal: abort.signal,
        onSample: setSample,
        onDtcCheck: (check) => setCodes([...new Set([...check.pending, ...check.stored])]),
      });
      setResult(done);
    } catch {
      setFailed(true);
    }
    setRecording(false);
  }

  const reading = (value: number | undefined, unit: string) => (value === undefined ? "—" : `${value} ${unit}`);

  return (
    <>
      <p className="text-sm font-semibold text-[var(--warn)]">
        Demo data, not a real drive. It plays {SPEED}× faster than real time.
      </p>
      <p className="text-sm text-[var(--text-muted)]">{drive.description.split(". ")[0]}.</p>

      {recording ? (
        <>
          <Panel title="Recording">
            <p role="status" className="font-silkscreen text-3xl text-[var(--peach)]">
              {clockText(sample?.t ?? 0)}
              <span className="sr-only"> of drive time</span>
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <Stat label="SPEED" value={sample?.speedKph === undefined ? "—" : speedText(sample.speedKph, units)} />
              <Stat label="ENGINE" value={reading(sample?.rpm, "rpm")} />
              <Stat label="COOLANT" value={sample?.coolantC === undefined ? "—" : tempText(sample.coolantC, units)} />
              <Stat label="VOLTAGE" value={reading(sample?.moduleV, "V")} />
            </dl>
            <p className="mt-3 font-mono-code text-sm">Codes now: {codes.length ? codes.join(", ") : "none"}</p>
          </Panel>
          <button type="button" className={`${primaryButton} w-full`} onClick={() => controller.current?.abort()}>
            STOP RECORDING
          </button>
        </>
      ) : (
        <button type="button" className={`${primaryButton} w-full`} onClick={start}>
          {result ? "DRIVE AGAIN" : "START TEST DRIVE"}
        </button>
      )}

      {failed && <p role="alert">The recording failed. Start it again.</p>}
      {result && !recording && <DriveResults recording={result} units={units} />}
    </>
  );
}

export default function DrivePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<(Appraisal & { units: Units }) | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Appraisal & { units: Units }>(`/appraisals/${id}`)
      .then(setData)
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const drive = data?.scan?.transport === "mock" ? demoDriveForVin(data.scan.vin.value) : undefined;

  return (
    <PageShell eyebrow="TEST DRIVE" title="DRIVE RECORDER" back={{ href: `/appraisal/${id}/findings`, label: "FINDINGS" }}>
      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !data ? (
        <Loading label="LOADING..." />
      ) : drive ? (
        <Recorder drive={drive} units={data.units} />
      ) : (
        <p>
          There is no demo drive for this car. Recording a real drive isn&apos;t available yet. The demo cars with a drive are
          the 2014 Jetta and the 2017 Civic.
        </p>
      )}
    </PageShell>
  );
}
