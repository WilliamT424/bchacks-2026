// Test-drive recorder (team update, idea 2): keeps reading the car while someone drives it.
//
// Runs over the same connection as the scan, after it. Each round reads the drive PIDs the car supports
// (speed and rpm first, they change fastest); every `dtcEveryMs` it also reads pending and stored codes, so a
// fault that comes back during the drive is caught. Stops on `signal.abort()`, a dropped link, or the time limit,
// and returns what it has. Read-only like everything else: every command goes through the session's allowlist.
// Pure TypeScript.

import { decodeDtcPayload, DTC_MODES } from "../obd/dtc";
import { Elm327Session } from "../obd/elm327";
import { DisconnectedError } from "../obd/errors";
import { parseResponse, primaryEcu } from "../obd/parse";
import { decodePid, PID_DECODERS, pidHex } from "../obd/pids";
import type { ObdTransport } from "../obd/transport";
import type { DriveDtcCheck, DriveRecording, DriveSample } from "./types";

type SampleField = Exclude<keyof DriveSample, "t">;

/** Mode 01 PIDs read each round, and the sample field each fills. */
export const DRIVE_PIDS: ReadonlyArray<readonly [number, SampleField]> = [
  [0x0d, "speedKph"],
  [0x0c, "rpm"],
  [0x05, "coolantC"],
  [0x42, "moduleV"],
  [0x04, "loadPct"],
  [0x11, "throttlePct"],
  [0x06, "stftPct"],
  [0x07, "ltftPct"],
  [0x10, "mafGs"],
];

export interface RecordOptions {
  transport: ObdTransport;
  /** Mode 01 PIDs per ECU, from the scan (`ScanResult.supportedPids`). Unsupported PIDs are never requested. */
  supportedPids: Record<string, string[]>;
  /** Abort to stop recording. */
  signal: AbortSignal;
  /** Pause between rounds. Default 1000 ms. */
  intervalMs?: number;
  /** How often to read trouble codes. The first read is at the start. Default 60 s. */
  dtcEveryMs?: number;
  /** Stop after this long. Default 45 min. */
  maxDurationMs?: number;
  onSample?: (sample: DriveSample) => void;
  onDtcCheck?: (check: DriveDtcCheck) => void;
  /** Clock, injectable for tests. */
  now?: () => number;
  /** One timeout for every command instead of the §8.10 policy. For tests. */
  commandTimeoutMs?: number;
}

export async function recordDrive(options: RecordOptions): Promise<DriveRecording> {
  const now = options.now ?? Date.now;
  const intervalMs = options.intervalMs ?? 1000;
  const dtcEveryMs = options.dtcEveryMs ?? 60_000;
  const maxDurationMs = options.maxDurationMs ?? 45 * 60_000;
  const start = now();
  const session = new Elm327Session(options.transport, { timeoutMs: options.commandTimeoutMs });
  const supported = new Set(Object.values(options.supportedPids).flat().map((pid) => parseInt(pid, 16)));
  const pids = DRIVE_PIDS.filter(([pid]) => supported.has(pid) && PID_DECODERS[pid] !== undefined);
  const ecus = Object.keys(options.supportedPids);

  const recording: DriveRecording = {
    schemaVersion: 1,
    startedAt: new Date(start).toISOString(),
    durationMs: 0,
    samples: [],
    dtcChecks: [],
  };
  let endedBy: NonNullable<DriveRecording["endedBy"]> = "stopped";
  let lastCheck = -Infinity;

  try {
    while (!options.signal.aborted) {
      const t = now() - start;
      if (t >= maxDurationMs) {
        endedBy = "time-limit";
        break;
      }
      if (t - lastCheck >= dtcEveryMs) {
        lastCheck = t;
        const check = await readCodes(session, t);
        recording.dtcChecks.push(check);
        options.onDtcCheck?.(check);
      }
      const sample: DriveSample = { t };
      for (const [pid, field] of pids) {
        const value = await readPid(session, pid, ecus);
        if (value !== null) sample[field] = value;
      }
      recording.samples.push(sample);
      options.onSample?.(sample);
      await pause(intervalMs, options.signal);
    }
  } catch (error) {
    if (!(error instanceof DisconnectedError)) throw error;
    endedBy = "disconnected";
  } finally {
    session.close();
  }

  recording.durationMs = Math.max(0, now() - start);
  recording.endedBy = endedBy;
  return recording;
}

/** One PID from the engine ECU (or the first that answers). Anything but a dropped link gives null. */
async function readPid(session: Elm327Session, pid: number, ecus: string[]): Promise<number | null> {
  const command = `01${pidHex(pid)}`;
  try {
    const payloads = parseResponse(await session.send(command), command);
    const ecu = primaryEcu([...ecus.filter((e) => payloads.has(e)), ...payloads.keys()]);
    const payload = ecu ? payloads.get(ecu) : undefined;
    return payload ? decodePid(pid, payload.subarray(2)) : null;
  } catch (error) {
    if (error instanceof DisconnectedError) throw error;
    return null;
  }
}

/** Pending and stored codes from every ECU. A missing answer counts as no codes. */
async function readCodes(session: Elm327Session, t: number): Promise<DriveDtcCheck> {
  const read = async (kind: "pending" | "stored") => {
    const { request } = DTC_MODES[kind];
    try {
      const payloads = parseResponse(await session.send(request), request);
      return [...new Set([...payloads.values()].flatMap((payload) => decodeDtcPayload(payload)))];
    } catch (error) {
      if (error instanceof DisconnectedError) throw error;
      return [];
    }
  };
  return { t, pending: await read("pending"), stored: await read("stored") };
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}
