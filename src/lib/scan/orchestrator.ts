// Scan orchestrator (PLAN.md §10): runs the read-only scan step by step and builds a ScanResult.
//
// The same code scans a real car over Web Bluetooth and a demo car over the mock transport.
// Only `connect` and `handshake` failures are fatal (they throw `ScanFailedError`). Any other step that fails
// adds to `errors` and the scan carries on. A dropped link or the 90-second ceiling stops the scan with
// `complete: false`; pass that result back as `resume` to re-run only the steps that didn't finish.
// Vehicle decode and recalls ("enrich") run on the server when the scan is saved.
// Pure TypeScript: no DOM, no Node APIs.

import { parseProtocol, parseVoltage } from "../obd/adapterInfo";
import { decodeDtcBytes, decodeDtcPayload, DTC_MODES, toDtc } from "../obd/dtc";
import { Elm327Session } from "../obd/elm327";
import {
  CarNotRespondingError,
  DisconnectedError,
  MalformedResponseError,
  NegativeResponseError,
  NoDataError,
  ObdError,
  UnsupportedProtocolError,
} from "../obd/errors";
import { codeForError, ERROR_CATALOG, type ErrorCode } from "../errors/catalog";
import { decodeMonitorStatus, type MonitorReport } from "../obd/monitors";
import { parseResponse, primaryEcu, responseLines } from "../obd/parse";
import {
  decodePid,
  decodeSupportedPids,
  DISTANCE_CAP_KM,
  hasNextRange,
  pidHex,
  SUPPORTED_RANGE_PIDS,
  WARMUPS_CAP,
} from "../obd/pids";
import type { ObdTransport } from "../obd/transport";
import { decodeVinPayload, isCheckDigitValid } from "../obd/vin";
import type { DtcKind, ScanResult } from "./types";

export type ScanStep = "connect" | "handshake" | "discover" | "vin" | "mil" | "readiness" | "history" | "freeze" | "live";

/** Steps in order, with the UI label (§10.1). `discover` is hidden. */
export const SCAN_STEPS: ReadonlyArray<{ id: ScanStep; label: string | null }> = [
  { id: "connect", label: "Connect adapter" },
  { id: "handshake", label: "Talk to the car" },
  { id: "discover", label: null },
  { id: "vin", label: "Read VIN" },
  { id: "mil", label: "Warning light & codes" },
  { id: "readiness", label: "Self-tests" },
  { id: "history", label: "Reset history" },
  { id: "freeze", label: "Snapshot when fault happened" },
  { id: "live", label: "Live data" },
];

export type ScanEvent = {
  step: ScanStep;
  status: "running" | "done" | "skipped" | "failed";
  detail?: string;
};

/**
 * A fatal failure in `connect` or `handshake`. `code` is an error-catalog code (src/lib/errors/catalog.ts);
 * the message and action are safe to show.
 */
export class ScanFailedError extends Error {
  readonly action: string;

  constructor(
    readonly step: ScanStep,
    readonly code: ErrorCode,
    message: string,
    readonly partial: ScanResult,
  ) {
    super(message);
    this.name = "ScanFailedError";
    this.action = ERROR_CATALOG[code].action;
  }
}

export interface ScanOptions {
  transport: ObdTransport;
  userOdometerKm: number;
  scenarioId?: string;
  onEvent?: (event: ScanEvent) => void;
  /** A partial result (complete: false) to continue. Steps it finished are not run again. */
  resume?: ScanResult;
  /** Hard ceiling for the whole scan, default 90 s (§8.10). */
  ceilingMs?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
  /** One timeout for every command instead of the §8.10 policy. For tests. */
  commandTimeoutMs?: number;
}

export const SCAN_CEILING_MS = 90_000;
const RAW_LOG_LINES = 300;
const LIVE_PIDS = [0x04, 0x05, 0x0c, 0x0d, 0x1f, 0x2f, 0x42, 0xa6] as const;
const FREEZE_PIDS = [0x04, 0x05, 0x0c, 0x0d] as const;
const STOP_CODES: ReadonlySet<string> = new Set<ErrorCode>(["disconnected", "scan_incomplete"]);

/** Stops the scan early: the link dropped or the ceiling was hit. */
class StopScan extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function emptyScanResult(transport: ObdTransport["kind"], userOdometerKm: number, startedAt: Date): ScanResult {
  return {
    schemaVersion: 1,
    startedAt: startedAt.toISOString(),
    finishedAt: startedAt.toISOString(),
    durationMs: 0,
    transport,
    adapter: { version: null, protocol: null, protocolLabel: null, voltage: null },
    vin: { value: null, source: null, checkDigitValid: null },
    ecus: [],
    supportedPids: {},
    mil: { on: false, dtcCount: 0 },
    monitors: {},
    ignition: null,
    dtcs: [],
    sinceCleared: { distanceKm: null, warmups: null, minutes: null, saturated: { distance: false, warmups: false } },
    withMil: { distanceKm: null, minutes: null },
    freezeFrame: null,
    live: {},
    odometer: { pidKm: null, userKm: userOdometerKm },
    engineRunning: null,
    errors: [],
    complete: false,
  };
}

/** The step a partial result stopped at, or null if it didn't stop early. */
export function stoppedAt(result: ScanResult): ScanStep | null {
  const stop = result.errors.find((error) => STOP_CODES.has(error.code));
  return stop ? (stop.step as ScanStep) : null;
}

export async function runScan(options: ScanOptions): Promise<ScanResult> {
  const now = options.now ?? Date.now;
  const startedMs = now();
  const deadline = startedMs + (options.ceilingMs ?? SCAN_CEILING_MS);
  const rawLog: string[] = [...(options.resume?.rawLog ?? [])];
  const result: ScanResult = options.resume
    ? structuredClone(options.resume)
    : emptyScanResult(options.transport.kind, options.userOdometerKm, new Date(startedMs));
  if (options.scenarioId) result.scenarioId = options.scenarioId;
  const resumeFrom = options.resume ? stoppedAt(options.resume) : null;
  if (options.resume) result.errors = result.errors.filter((error) => !STOP_CODES.has(error.code));

  const emit = (step: ScanStep, status: ScanEvent["status"], detail?: string) =>
    options.onEvent?.({ step, status, detail });

  const session = new Elm327Session(options.transport, {
    timeoutMs: options.commandTimeoutMs,
    onLog: (line) => {
      rawLog.push(line);
      if (rawLog.length > RAW_LOG_LINES) rawLog.splice(0, rawLog.length - RAW_LOG_LINES);
    },
  });

  /** Supported mode 01 PIDs per ECU, as numbers. */
  const supported = new Map<string, Set<number>>(
    Object.entries(result.supportedPids).map(([ecu, pids]) => [ecu, new Set(pids.map((p) => parseInt(p, 16)))]),
  );
  const supportedByAny = (pid: number) => [...supported.values()].some((set) => set.has(pid));
  const ecuOrder = () => {
    const primary = primaryEcu(result.ecus);
    return primary ? [primary, ...result.ecus.filter((ecu) => ecu !== primary)] : result.ecus;
  };

  /** Send through the session, honouring the ceiling and turning a dropped link into a stop. */
  const send = async (command: string): Promise<string> => {
    if (now() > deadline) throw new StopScan("scan_incomplete", "The scan hit its 90-second limit. Showing what we have.");
    try {
      return await session.send(command);
    } catch (error) {
      if (error instanceof DisconnectedError) throw new StopScan("disconnected", error.message);
      throw error;
    }
  };

  /** The step now running, for errors recorded from inside it. */
  let current: ScanStep = "handshake";

  /** A module left out of an answer is still a failed read: record it once per step, so it isn't read as "nothing there". */
  const moduleDropped = (ecu: string) => {
    const code: ErrorCode = codeForError(new MalformedResponseError(ecu));
    const message = `${ERROR_CATALOG[code].message} (module ${ecu})`;
    if (result.errors.some((e) => e.step === current && e.message === message)) return;
    result.errors.push({ step: current, code, message });
  };

  /** Send an OBD request and parse it. NO DATA and refusals give null (not supported). */
  const query = async (command: string): Promise<Map<string, Uint8Array> | null> => {
    try {
      return parseResponse(await send(command), command, moduleDropped);
    } catch (error) {
      if (error instanceof NoDataError || error instanceof NegativeResponseError) return null;
      throw error;
    }
  };

  /** A numeric mode 01 PID from the first ECU (engine first) that answers it. */
  const readPid = async (pid: number): Promise<number | null> => {
    if (!supportedByAny(pid)) return null;
    const payloads = await query(`01${pidHex(pid)}`);
    if (!payloads) return null;
    for (const ecu of [...ecuOrder(), ...payloads.keys()]) {
      const payload = payloads.get(ecu);
      if (payload) return decodePid(pid, payload.subarray(2));
    }
    return null;
  };

  const addSupported = (payloads: Map<string, Uint8Array>, base: number) => {
    for (const [ecu, payload] of payloads) {
      if (!supported.has(ecu)) supported.set(ecu, new Set());
      for (const pid of decodeSupportedPids(base, payload.subarray(2))) supported.get(ecu)!.add(pid);
    }
  };

  const fatal = (step: ScanStep, error: unknown): never => {
    emit(step, "failed");
    finish(false);
    const code = error instanceof StopScan ? error.code : codeForError(error);
    const message =
      error instanceof ObdError || error instanceof StopScan ? error.message : "Something went wrong talking to the car.";
    throw new ScanFailedError(step, code, message, result);
  };

  const finish = (complete: boolean) => {
    result.supportedPids = Object.fromEntries(
      [...supported].map(([ecu, pids]) => [
        ecu,
        [...pids].filter((p) => !(SUPPORTED_RANGE_PIDS as readonly number[]).includes(p)).sort((a, b) => a - b).map(pidHex),
      ]),
    );
    const finishedMs = now();
    result.finishedAt = new Date(finishedMs).toISOString();
    result.durationMs = Math.max(0, finishedMs - Date.parse(result.startedAt));
    result.complete = complete;
    result.rawLog = rawLog.slice(-RAW_LOG_LINES);
    session.close(); // stop listening, so a test-drive recording can use the same connection
  };

  // ---- connect + handshake (fatal; always run, including on resume, because the session is new) ----
  emit("connect", "running");
  try {
    if (!options.transport.isConnected()) await options.transport.connect();
    const { version } = await session.init();
    result.adapter.version = version;
  } catch (error) {
    fatal("connect", error);
  }
  emit("connect", "done", result.adapter.version ?? undefined);

  emit("handshake", "running");
  try {
    const answer = await send("0100");
    responseLines(answer, "0100"); // throws UNABLE TO CONNECT, BUS ERROR … before the protocol matters
    const protocol = parseProtocol(await sendOrEmpty(session, "ATDPN"));
    result.adapter.protocol = protocol?.id ?? null;
    result.adapter.protocolLabel = protocol?.label ?? null;
    if (protocol && !protocol.supported) throw new UnsupportedProtocolError();
    const payloads = parseResponse(answer, "0100", moduleDropped);
    result.ecus = [...new Set([...result.ecus, ...payloads.keys()])];
    addSupported(payloads, 0x00);
    result.adapter.voltage = parseVoltage(await sendOrEmpty(session, "ATRV"));
  } catch (error) {
    fatal("handshake", error instanceof NoDataError ? new CarNotRespondingError() : error);
  }
  emit("handshake", "done", result.adapter.protocolLabel ?? undefined);

  // ---- the rest: failures are recorded and the scan carries on ----
  const steps: Array<[ScanStep, () => Promise<string | undefined>]> = [
    [
      "discover",
      async () => {
        let base = 0x00;
        while (base < 0xa0) {
          const ecusWithNext = [...supported].filter(([, pids]) => pids.has(base + 0x20)).length;
          if (ecusWithNext === 0) break;
          base += 0x20;
          const payloads = await query(`01${pidHex(base)}`);
          if (!payloads) break;
          addSupported(payloads, base);
          if (![...payloads.values()].some((payload) => hasNextRange(payload.subarray(2)))) break;
        }
        return undefined;
      },
    ],
    [
      "vin",
      async () => {
        const payloads = await query("0902");
        const vin = payloads
          ? ecuOrder()
              .concat([...payloads.keys()])
              .map((ecu) => payloads.get(ecu))
              .map((payload) => (payload ? decodeVinPayload(payload) : null))
              .find((value) => value !== null) ?? null
          : null;
        result.vin = vin
          ? { value: vin, source: "obd", checkDigitValid: isCheckDigitValid(vin) }
          : { value: null, source: null, checkDigitValid: null };
        return vin ?? "Not reported by this car";
      },
    ],
    [
      "mil",
      async () => {
        const errors: unknown[] = [];
        if (supportedByAny(0x01)) {
          const payloads = await attempt(() => query("0101"), errors);
          if (payloads) {
            const decoded: Array<[string, MonitorReport]> = [];
            let firstDecodeError: unknown = null;
            for (const [ecu, payload] of payloads) {
              try {
                decoded.push([ecu, decodeMonitorStatus(payload.subarray(2))]);
              } catch (error) {
                firstDecodeError ??= error;
              }
            }
            if (decoded.length === 0) {
              errors.push(firstDecodeError);
            } else {
              let on = false;
              let count = 0;
              for (const [, report] of decoded) {
                on ||= report.mil;
                count += report.dtcCount;
              }
              const primary = primaryEcu(decoded.map(([ecu]) => ecu));
              const primaryReport = decoded.find(([ecu]) => ecu === primary)?.[1];
              if (primaryReport) {
                result.monitors = primaryReport.monitors;
                result.ignition = primaryReport.ignition;
              }
              result.mil = { on, dtcCount: count };
            }
          }
        }
        result.dtcs = [];
        for (const kind of ["stored", "pending", "permanent"] as DtcKind[]) {
          const payloads = await attempt(() => query(DTC_MODES[kind].request), errors);
          for (const [ecu, payload] of payloads ?? []) {
            for (const code of decodeDtcPayload(payload)) result.dtcs.push(toDtc(code, kind, ecu));
          }
        }
        if (errors.length) throw errors[0];
        return result.mil.on ? "Warning light ON" : "Warning light off";
      },
    ],
    ["readiness", async () => (Object.keys(result.monitors).length > 0 ? undefined : "Not reported by this car")],
    [
      "history",
      async () => {
        const errors: unknown[] = [];
        const distance = await attempt(() => readPid(0x31), errors);
        const warmups = await attempt(() => readPid(0x30), errors);
        result.sinceCleared = {
          distanceKm: distance,
          warmups,
          minutes: await attempt(() => readPid(0x4e), errors),
          saturated: { distance: distance === DISTANCE_CAP_KM, warmups: warmups === WARMUPS_CAP },
        };
        result.withMil = { distanceKm: await attempt(() => readPid(0x21), errors), minutes: await attempt(() => readPid(0x4d), errors) };
        if (errors.length) throw errors[0];
        return undefined;
      },
    ],
    [
      "freeze",
      async () => {
        const payloads = await query("020200");
        const primary = payloads ? ecuOrder().map((ecu) => payloads.get(ecu)).find(Boolean) : undefined;
        const dtc = primary && primary.length >= 5 ? decodeDtcBytes(primary[3], primary[4]) : null;
        if (!dtc) {
          result.freezeFrame = null;
          return "No snapshot stored";
        }
        const frame: NonNullable<ScanResult["freezeFrame"]> = { dtc };
        const fields = { 0x04: "loadPct", 0x05: "coolantC", 0x0c: "rpm", 0x0d: "speedKph" } as const;
        for (const pid of FREEZE_PIDS) {
          const answer = await query(`02${pidHex(pid)}00`);
          const payload = answer ? ecuOrder().map((ecu) => answer.get(ecu)).find(Boolean) : undefined;
          if (payload) frame[fields[pid]] = decodePid(pid, payload.subarray(3));
        }
        result.freezeFrame = frame;
        return dtc;
      },
    ],
    [
      "live",
      async () => {
        const fields = {
          0x04: "loadPct",
          0x05: "coolantC",
          0x0c: "rpm",
          0x0d: "speedKph",
          0x1f: "runtimeS",
          0x2f: "fuelPct",
          0x42: "moduleV",
        } as const;
        for (const pid of LIVE_PIDS) {
          const value = await readPid(pid);
          if (value === null) continue;
          if (pid === 0xa6) result.odometer.pidKm = value;
          else result.live[fields[pid]] = value;
        }
        result.engineRunning = result.live.rpm === undefined ? null : result.live.rpm > 300;
        return result.engineRunning === false ? "Engine off: live data and charging checks skipped." : undefined;
      },
    ],
  ];

  const startIndex = resumeFrom ? Math.max(0, steps.findIndex(([id]) => id === resumeFrom)) : 0;
  for (const [index, [step, run]] of steps.entries()) {
    if (index < startIndex) continue;
    current = step;
    emit(step, "running");
    try {
      emit(step, "done", await run());
    } catch (error) {
      if (error instanceof StopScan) {
        result.errors.push({ step, code: error.code, message: error.message });
        emit(step, "failed", error.message);
        for (const [later] of steps.slice(index + 1)) emit(later, "skipped");
        finish(false);
        return result;
      }
      // Catalog codes and messages (docs/scan-format.md). A VIN that can't be read asks for it to be typed.
      const code: ErrorCode = step === "vin" ? "vin_unreadable" : codeForError(error);
      result.errors.push({ step, code, message: ERROR_CATALOG[code].message });
      emit(step, "failed");
    }
  }

  finish(true);
  return result;
}

/**
 * Run one read inside a step. A failure other than `StopScan` is pushed to `errors` and gives null, so the step
 * keeps its other readings; the step rethrows `errors[0]` once it has saved them.
 */
async function attempt<T>(read: () => Promise<T>, errors: unknown[]): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof StopScan) throw error;
    errors.push(error);
    return null;
  }
}

/** Send a setup command whose failure doesn't matter; a timeout gives an empty answer. */
async function sendOrEmpty(session: Elm327Session, command: string): Promise<string> {
  try {
    return await session.send(command);
  } catch (error) {
    if (error instanceof DisconnectedError) throw error;
    return "";
  }
}
