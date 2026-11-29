"use client";

// Test-drive recorder: start, stop and read the results. Only the demo cars' scripted drives work so far;
// recording a real car waits for the Bluetooth connection. Results are not saved.
import { Car, Gauge, Play, RotateCcw, Square } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { speedText, tempText } from "@/components/format";
import { CodeChip, ErrorState, IconTile, Loading, Notice, PageShell, Panel, Pill, primaryButton, StatTile } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { ALERT_SAMPLES, liveCheck, STALE_AFTER_MS } from "@/lib/drive/alerts";
import { demoDriveForVin, recordDemoDrive } from "@/lib/drive/demoRun";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";
import type { Units } from "@/lib/rules/types";
import type { DemoDrive } from "@/lib/sim/drives";
import { DriveResults, reading } from "./DriveResults";
import { LiveAlerts } from "./LiveAlerts";

const SPEED = 30;

const clockText = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

type Shell = { title: string; back: { href: string; label: string } };

function Recorder({ drive, units, shell }: { drive: DemoDrive; units: Units; shell: Shell }) {
  const [recording, setRecording] = useState(false);
  const [sample, setSample] = useState<DriveSample | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [result, setResult] = useState<DriveRecording | null>(null);
  const [failed, setFailed] = useState(false);
  const [recent, setRecent] = useState<DriveSample[]>([]);
  const controller = useRef<AbortController | null>(null);
  const staleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Leaving the page stops the recording.
  useEffect(
    () => () => {
      controller.current?.abort();
      clearTimeout(staleTimer.current);
    },
    [],
  );

  function take(next: DriveSample) {
    setSample(next);
    setRecent((before) => [...before, next].slice(-ALERT_SAMPLES));
    // Readings that stop arriving no longer describe the car, so their alerts go.
    clearTimeout(staleTimer.current);
    staleTimer.current = setTimeout(() => setRecent([]), STALE_AFTER_MS);
  }

  async function start() {
    const abort = new AbortController();
    controller.current = abort;
    setRecording(true);
    setSample(null);
    setRecent([]);
    setCodes([]);
    setResult(null);
    setFailed(false);
    try {
      const done = await recordDemoDrive(drive, {
        speed: SPEED,
        signal: abort.signal,
        onSample: take,
        onDtcCheck: (check) => setCodes([...new Set([...check.pending, ...check.stored])]),
      });
      setResult(done);
    } catch {
      setFailed(true);
    }
    clearTimeout(staleTimer.current);
    setRecording(false);
  }

  const value = (n: number | undefined, unit: string) => (n === undefined ? { value: "—" } : { value: String(n), unit });

  return (
    <PageShell
      {...shell}
      footer={
        recording ? (
          <button type="button" className={primaryButton} onClick={() => controller.current?.abort()}>
            <Square size={18} fill="currentColor" aria-hidden />
            Stop recording
          </button>
        ) : (
          <button type="button" className={primaryButton} onClick={start}>
            {result ? <RotateCcw size={20} aria-hidden /> : <Play size={20} fill="currentColor" aria-hidden />}
            {result ? "Drive again" : "Start test drive"}
          </button>
        )
      }
    >
      <Notice tone="warn">Demo data, not a real drive. It plays {SPEED}× faster than real time.</Notice>

      {recording ? (
        <>
          <Panel>
            <div className="flex items-center justify-between gap-3">
              <p role="status" className="font-rounded tnum text-display text-[56px] font-semibold leading-[60px] tracking-tight">
                {clockText(sample?.t ?? 0)}
                <span className="sr-only"> of drive time</span>
              </p>
              <Pill tone="bad" icon={<span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-bad" />}>
                Recording
              </Pill>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <StatTile label="Speed" {...(sample?.speedKph === undefined ? { value: "—" } : reading(speedText(sample.speedKph, units)))} />
              <StatTile label="Engine speed" {...value(sample?.rpm, "rpm")} />
              <StatTile label="Coolant" {...(sample?.coolantC === undefined ? { value: "—" } : reading(tempText(sample.coolantC, units)))} />
              <StatTile label="Voltage" {...value(sample?.moduleV, "V")} />
            </dl>
            <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-2">
              <span className="text-[17px]">Codes now</span>
              {codes.length ? (
                <span className="flex flex-wrap justify-end gap-1.5">
                  {codes.map((code) => (
                    <CodeChip key={code} code={code} />
                  ))}
                </span>
              ) : (
                <span className="text-[17px] text-muted">None</span>
              )}
            </div>
          </Panel>
          <LiveAlerts check={liveCheck(recent, units)} waiting={recent.length === 0} />
        </>
      ) : (
        !result && (
          <Panel>
            <div className="flex items-center gap-3.5">
              <IconTile>
                <Gauge size={18} aria-hidden />
              </IconTile>
              <p className="text-headline">{drive.description.split(". ")[0]}.</p>
            </div>
            <p className="mt-3 text-[15px] leading-5 text-muted">
              Records speed, engine speed, coolant and voltage, and checks for new fault codes along the way.
            </p>
          </Panel>
        )
      )}

      {failed && (
        <Notice tone="bad" role="alert">
          The recording failed. Start it again.
        </Notice>
      )}
      {result && !recording && <DriveResults recording={result} units={units} />}
    </PageShell>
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
  const shell: Shell = { title: "Test drive", back: { href: `/appraisal/${id}/findings`, label: "Findings" } };

  if (data && drive) return <Recorder drive={drive} units={data.units} shell={shell} />;

  let body: ReactNode;
  if (error) body = <ErrorState error={error} onRetry={load} />;
  else if (!data) body = <Loading label="Loading test drive…" />;
  else
    body = (
      <Panel>
        <div className="flex flex-col items-center py-4 text-center">
          <IconTile color="var(--surface-3)">
            <Car size={18} aria-hidden />
          </IconTile>
          <p className="mt-3 text-[17px] font-semibold">No demo drive for this car</p>
          <p className="mt-1 max-w-sm text-[15px] leading-5 text-muted">
            Recording a real drive isn&apos;t available yet. The demo cars with a drive are the 2014 Jetta and the 2017 Civic.
          </p>
        </div>
      </Panel>
    );

  return <PageShell {...shell}>{body}</PageShell>;
}
