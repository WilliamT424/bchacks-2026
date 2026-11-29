// Re-derive scan facts from the raw adapter log (issue #47). The phone decodes the scan and posts JSON, so a
// changed app could post made-up values. When the scan carries `rawLog` (the adapter transcript), the server
// decodes the VIN, the warning light, the codes and the reset counters from it again with the same parsers
// (src/lib/obd) and compares. This makes faking harder, not impossible: a changed app could fake the log too.
// Pure and isomorphic.
import { decodeDtcPayload, DTC_MODES } from "../obd/dtc";
import { decodeMonitorStatus } from "../obd/monitors";
import { parseResponse } from "../obd/parse";
import { decodePid } from "../obd/pids";
import { decodeVinPayload } from "../obd/vin";
import type { DtcKind, ScanResult } from "../scan/types";

export type RawLogStatus = "consistent" | "mismatch" | "no_log";

export type RawLogMismatch = { field: string; scan: string; log: string };

export type RawLogCheck = {
  status: RawLogStatus;
  // Fields that were found in the log and compared. A field whose request isn't in the log (the log keeps only
  // the last 300 lines) is not checked, never counted as a mismatch.
  checked: string[];
  mismatches: RawLogMismatch[];
  lines: number;
  message: string;
};

type Exchange = { command: string; reply: string };

/** Split the transcript into commands (lines starting with ">") and the reply lines after each. */
export function splitTranscript(rawLog: readonly string[]): Exchange[] {
  const out: Exchange[] = [];
  for (const line of rawLog) {
    if (line.startsWith(">")) out.push({ command: line.slice(1).replace(/\s+/g, "").toUpperCase(), reply: "" });
    else if (out.length) out[out.length - 1].reply += (out[out.length - 1].reply ? "\n" : "") + line;
  }
  return out;
}

const fmt = (v: unknown) => (v === null || v === undefined ? "none" : Array.isArray(v) ? (v.length ? v.join(", ") : "none") : String(v));

export function checkRawLog(scan: ScanResult): RawLogCheck {
  const rawLog = scan.rawLog ?? [];
  if (rawLog.length === 0) {
    return { status: "no_log", checked: [], mismatches: [], lines: 0, message: "This scan has no adapter log, so it couldn't be checked against one." };
  }
  // The last answer to each command counts, as it does in the scan (a resumed scan may repeat one).
  const answers = new Map<string, string>();
  for (const { command, reply } of splitTranscript(rawLog)) answers.set(command, reply);
  const parsed = (command: string): Map<string, Uint8Array> | null | undefined => {
    if (!answers.has(command)) return undefined; // not in the log: not checked
    try {
      return parseResponse(answers.get(command)!, command);
    } catch {
      return null; // NO DATA, a refusal or a garbled reply: the car reported nothing
    }
  };

  const checked: string[] = [];
  const mismatches: RawLogMismatch[] = [];
  const compare = (field: string, scanValue: unknown, logValue: unknown) => {
    checked.push(field);
    if (fmt(scanValue) !== fmt(logValue)) mismatches.push({ field, scan: fmt(scanValue), log: fmt(logValue) });
  };

  // VIN (09 02).
  const vin = parsed("0902");
  if (vin !== undefined) {
    const fromLog = vin ? ([...vin.values()].map((p) => decodeVinPayload(p)).find((v) => v !== null) ?? null) : null;
    compare("vin", scan.vin.source === "obd" ? scan.vin.value : null, fromLog);
  }

  // Warning light and code count (01 01), summed over ECUs like the scan does.
  const status = parsed("0101");
  if (status) {
    let on = false;
    let count = 0;
    for (const payload of status.values()) {
      const report = decodeMonitorStatus(payload.subarray(2));
      on ||= report.mil;
      count += report.dtcCount;
    }
    compare("mil.on", scan.mil.on, on);
    compare("mil.dtcCount", scan.mil.dtcCount, count);
  }

  // Codes by kind (03 stored, 07 pending, 0A permanent).
  for (const kind of ["stored", "pending", "permanent"] as DtcKind[]) {
    const answer = parsed(DTC_MODES[kind].request);
    if (answer === undefined) continue;
    const fromLog = [...new Set([...(answer?.values() ?? [])].flatMap((p) => decodeDtcPayload(p)))].sort();
    const fromScan = [...new Set(scan.dtcs.filter((d) => d.kind === kind).map((d) => d.code))].sort();
    compare(`dtcs.${kind}`, fromScan, fromLog);
  }

  // Reset evidence and distance with the light on (mode 01 PIDs).
  const pids: Array<[string, number, number | null]> = [
    ["sinceCleared.distanceKm", 0x31, scan.sinceCleared.distanceKm],
    ["sinceCleared.warmups", 0x30, scan.sinceCleared.warmups],
    ["sinceCleared.minutes", 0x4e, scan.sinceCleared.minutes],
    ["withMil.distanceKm", 0x21, scan.withMil.distanceKm],
    ["odometer.pidKm", 0xa6, scan.odometer.pidKm],
  ];
  for (const [field, pid, scanValue] of pids) {
    const command = `01${pid.toString(16).toUpperCase().padStart(2, "0")}`;
    const answer = parsed(command);
    if (answer === undefined) continue;
    const payload = answer ? [...answer.values()][0] : undefined;
    let fromLog: number | null = null;
    try {
      fromLog = payload ? decodePid(pid, payload.subarray(2)) : null;
    } catch {
      fromLog = null;
    }
    compare(field, scanValue, fromLog);
  }

  const lines = rawLog.length;
  if (mismatches.length) {
    return {
      status: "mismatch",
      checked,
      mismatches,
      lines,
      message: `Some scan values don't match the adapter log sent with them (${mismatches.map((m) => m.field).join(", ")}). Scan the car again before relying on this report.`,
    };
  }
  return {
    status: "consistent",
    checked,
    mismatches,
    lines,
    message: checked.length
      ? `The scan values match the adapter log sent with them (${checked.length} checked).`
      : "The adapter log has none of the answers this check reads, so nothing could be compared.",
  };
}
