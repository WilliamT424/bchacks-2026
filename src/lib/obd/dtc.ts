// Trouble-code decoding (PLAN.md §8.7). Two bytes become a five-character code such as P0420.
// Pure TypeScript. Plain-English descriptions live in kb/dtc.json and are looked up by the server.

import type { Dtc, DtcKind } from "../scan/types";
import { MalformedResponseError } from "./errors";

const LETTERS = ["P", "C", "B", "U"] as const;
const SYSTEMS = { P: "powertrain", C: "chassis", B: "body", U: "network" } as const;

/** Decode one two-byte code. `00 00` means "no code" and gives null. */
export function decodeDtcBytes(high: number, low: number): string | null {
  if (high === 0 && low === 0) return null;
  const letter = LETTERS[(high >> 6) & 0x03];
  const first = (high >> 4) & 0x03;
  const second = (high & 0x0f).toString(16).toUpperCase();
  const last = low.toString(16).toUpperCase().padStart(2, "0");
  return `${letter}${first}${second}${last}`;
}

/** The response byte for each DTC request: 03 → 43 (stored), 07 → 47 (pending), 0A → 4A (permanent). */
export const DTC_MODES: Readonly<Record<DtcKind, { request: string; response: number }>> = {
  stored: { request: "03", response: 0x43 },
  pending: { request: "07", response: 0x47 },
  permanent: { request: "0A", response: 0x4a },
};

/**
 * Codes in a CAN response to mode 03, 07 or 0A: `payload[0]` is the response byte, `payload[1]` the number of codes,
 * then two bytes per code. `00 00` pairs are skipped and repeats removed. Reads at most the declared count.
 */
export function decodeDtcPayload(payload: ArrayLike<number>): string[] {
  if (payload.length < 2) throw new MalformedResponseError("Trouble-code answer has no count byte");
  const count = payload[1];
  const codes: string[] = [];
  for (let i = 0; i < count && 2 + i * 2 + 1 < payload.length; i++) {
    const code = decodeDtcBytes(payload[2 + i * 2], payload[3 + i * 2]);
    if (code && !codes.includes(code)) codes.push(code);
  }
  return codes;
}

/** The system a code belongs to, from its letter. */
export function dtcSystem(code: string): Dtc["system"] {
  return SYSTEMS[code[0] as keyof typeof SYSTEMS];
}

/**
 * Generic (SAE-defined) codes mean the same on every car; the rest are manufacturer-specific (§8.7).
 * Generic: second character 0, or P2xxx, or P34xx–P39xx, or B3/C3/U3.
 */
export function isGenericDtc(code: string): boolean {
  const letter = code[0];
  const first = code[1];
  if (first === "0") return true;
  if (letter === "P" && first === "2") return true;
  if (letter === "P" && first === "3") return "456789".includes(code[2]);
  return first === "3" && (letter === "B" || letter === "C" || letter === "U");
}

/** Build the tagged object the scan stores. */
export function toDtc(code: string, kind: DtcKind, ecu: string): Dtc {
  return { code, kind, ecu, system: dtcSystem(code), generic: isGenericDtc(code) };
}
