// From the adapter's text to one validated payload per ECU (PLAN.md §8.5).
//
//   "SEARCHING...\n7E8 06 41 00 BE 3F A8 13"  →  Map { "7E8" => [41 00 BE 3F A8 13] }
//
// Status lines are dropped, error lines throw the typed error from §8.2, frames are reassembled per ECU,
// and each payload is checked against the request. Pure TypeScript: no DOM, no Node APIs.

import {
  BufferFullError,
  BusError,
  CarNotRespondingError,
  MalformedResponseError,
  NegativeResponseError,
  NoDataError,
  ObdError,
  StoppedError,
  UnknownCommandError,
} from "./errors";
import { parseFrameLine, reassemble } from "./isotp";

/** Lines that only report progress. `BUS INIT: ...ERROR` is not one of them. */
function isStatusLine(line: string): boolean {
  return (
    /^SEARCHING\.*$/.test(line) ||
    line === "OK" ||
    line === ">" ||
    (line.startsWith("BUS INIT") && !line.includes("ERROR"))
  );
}

/** The typed error for an adapter error line, or null if the line isn't one. */
export function errorForLine(line: string): ObdError | null {
  const text = line.trim().toUpperCase();
  if (text === "NO DATA") return new NoDataError("NO DATA");
  if (text === "UNABLE TO CONNECT") return new CarNotRespondingError();
  if (text === "BUFFER FULL") return new BufferFullError("BUFFER FULL");
  if (text === "STOPPED") return new StoppedError("STOPPED");
  if (text === "?") return new UnknownCommandError("?");
  if (text.includes("ERROR") || text === "BUS BUSY" || /^ERR\d{2}$/.test(text)) return new BusError();
  return null;
}

/**
 * Split raw adapter text into its data lines: normalise line endings, trim, drop blank and status lines, and drop
 * an echo of the request (if echo is still on). Throws the mapped error if any line is an error line.
 */
export function responseLines(raw: string, request?: string): string[] {
  const echo = request?.replace(/\s+/g, "").toUpperCase();
  const lines: string[] = [];
  for (const rawLine of raw.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim().toUpperCase();
    if (!line || isStatusLine(line)) continue;
    if (echo && line.replace(/\s+/g, "") === echo) continue;
    const error = errorForLine(line);
    if (error) throw error;
    lines.push(line);
  }
  return lines;
}

/** Mode and PID of a request such as `0100`, `03`, `020200` or `0902`. */
export function requestParts(request: string): { mode: number; pid: number | null } {
  const text = request.replace(/\s+/g, "").toUpperCase();
  if (!/^[0-9A-F]{2,}$/.test(text)) throw new MalformedResponseError(`Not an OBD request: "${request}"`);
  return { mode: parseInt(text.slice(0, 2), 16), pid: text.length >= 4 ? parseInt(text.slice(2, 4), 16) : null };
}

const MODES_WITH_PID = new Set([0x01, 0x02, 0x09]);

/**
 * Parse the adapter's answer to an OBD request into one payload per ECU, in the order the ECUs answered.
 * Each payload starts with the response byte (`request mode + 0x40`), then the PID for modes 01, 02 and 09.
 *
 * - An ECU that answers `7F <mode> <nrc>` is left out. If every ECU does, throws `NegativeResponseError`.
 * - An ECU whose answer doesn't match the request is left out. If none match, throws `MalformedResponseError`.
 * - An ECU whose frames are broken is left out and passed to `onDropped`. If every ECU's are, throws
 *   `MalformedResponseError`.
 * - `NO DATA`, `UNABLE TO CONNECT` and the other error lines throw their typed errors (§8.2).
 */
export function parseResponse(
  raw: string,
  request: string,
  onDropped?: (ecu: string) => void,
): Map<string, Uint8Array> {
  const { mode, pid } = requestParts(request);
  const lines = responseLines(raw, request);
  if (lines.length === 0) throw new NoDataError(`No answer to ${request}`);

  const payloads = reassemble(lines.map(parseFrameLine), onDropped);
  const valid = new Map<string, Uint8Array>();
  let negative: NegativeResponseError | null = null;
  for (const [ecu, payload] of payloads) {
    if (payload[0] === 0x7f) {
      negative ??= new NegativeResponseError(payload[1] ?? mode, payload[2] ?? 0);
      continue;
    }
    if (payload[0] !== mode + 0x40) continue;
    if (MODES_WITH_PID.has(mode) && pid !== null && payload[1] !== pid) continue;
    valid.set(ecu, payload);
  }
  if (valid.size > 0) return valid;
  if (negative) throw negative;
  throw new MalformedResponseError(`No ECU gave a valid answer to ${request}`);
}

/**
 * The ECU whose readiness and live data count: `7E8` (engine) on 11-bit cars, otherwise the first to answer (§8.5).
 */
export function primaryEcu(ecus: readonly string[]): string | null {
  if (ecus.includes("7E8")) return "7E8";
  if (ecus.includes("18DAF110")) return "18DAF110";
  return ecus[0] ?? null;
}
