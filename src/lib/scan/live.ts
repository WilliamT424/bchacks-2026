// Live data stream (issue #69): keeps reading the gauges after the scan, so a live-data tab can show RPM
// moving when someone revs the engine. The scan itself reads live data once, which is a snapshot.
//
// Runs over the same connection as the scan, after it (runScan's session.close() only stops listening).
// Fast-changing PIDs (rpm, speed, throttle, load) are read every round; slow ones (coolant, voltage) every
// few rounds, so the needle that moves stays quick on a slow adapter. No codes, no recording: only the
// latest values go to `onSample`. Stops on `signal.abort()` or a dropped link. Read-only like everything
// else: every command goes through the session's allowlist. Pure TypeScript.

import { Elm327Session } from "../obd/elm327";
import { DisconnectedError } from "../obd/errors";
import { parseResponse, primaryEcu } from "../obd/parse";
import { decodePid, PID_DECODERS, pidHex } from "../obd/pids";
import type { ObdTransport } from "../obd/transport";

export type LiveField = "rpm" | "speedKph" | "throttlePct" | "loadPct" | "coolantC" | "moduleV";

export type LiveSample = {
  // Milliseconds since the stream started.
  t: number;
  // Only the fields the car answered this round. A field missing here keeps its last value on screen.
  values: Partial<Record<LiveField, number>>;
};

/** Read every round. */
export const FAST_LIVE_PIDS: ReadonlyArray<readonly [number, LiveField]> = [
  [0x0c, "rpm"],
  [0x0d, "speedKph"],
  [0x11, "throttlePct"],
  [0x04, "loadPct"],
];
/** Read every `slowEvery` rounds: they change slowly. */
export const SLOW_LIVE_PIDS: ReadonlyArray<readonly [number, LiveField]> = [
  [0x05, "coolantC"],
  [0x42, "moduleV"],
];

export interface LiveOptions {
  transport: ObdTransport;
  /** Mode 01 PIDs per ECU, from the scan (`ScanResult.supportedPids`). Unsupported PIDs are never requested. */
  supportedPids: Record<string, string[]>;
  /** Abort to stop the stream. */
  signal: AbortSignal;
  onSample: (sample: LiveSample) => void;
  /** Pause between rounds. Default 0: an ELM327 round trip already takes ~50-150 ms per PID. */
  intervalMs?: number;
  /** Read the slow PIDs every this many rounds. Default 5. */
  slowEvery?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
  /** One timeout for every command instead of the §8.10 policy. For tests. */
  commandTimeoutMs?: number;
}

export type LiveStreamEnd = { endedBy: "stopped" | "disconnected" | "unsupported"; rounds: number };

export async function streamLiveData(options: LiveOptions): Promise<LiveStreamEnd> {
  const now = options.now ?? Date.now;
  const slowEvery = Math.max(1, options.slowEvery ?? 5);
  const start = now();
  const supported = new Set(Object.values(options.supportedPids).flat().map((pid) => parseInt(pid, 16)));
  const usable = (list: ReadonlyArray<readonly [number, LiveField]>) =>
    list.filter(([pid]) => supported.has(pid) && PID_DECODERS[pid] !== undefined);
  const fast = usable(FAST_LIVE_PIDS);
  const slow = usable(SLOW_LIVE_PIDS);
  if (fast.length + slow.length === 0) return { endedBy: "unsupported", rounds: 0 };

  const ecus = Object.keys(options.supportedPids);
  const session = new Elm327Session(options.transport, { timeoutMs: options.commandTimeoutMs });
  let rounds = 0;
  try {
    while (!options.signal.aborted) {
      const pids = rounds % slowEvery === 0 ? [...fast, ...slow] : fast;
      const values: LiveSample["values"] = {};
      for (const [pid, field] of pids) {
        if (options.signal.aborted) break;
        const value = await readPid(session, pid, ecus);
        if (value !== null) values[field] = value;
      }
      rounds++;
      if (options.signal.aborted) break;
      options.onSample({ t: now() - start, values });
      await pause(options.intervalMs ?? 0, options.signal);
    }
  } catch (error) {
    if (!(error instanceof DisconnectedError)) throw error;
    return { endedBy: "disconnected", rounds };
  } finally {
    session.close();
  }
  return { endedBy: "stopped", rounds };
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

function pause(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  // Yield even at 0 ms so the screen can paint between rounds.
  return new Promise((resolve) => {
    const timer = setTimeout(done, Math.max(0, ms));
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}
