// Mode 01 PID decoders and supported-PID discovery (PLAN.md §8.6).
// Decoders take the data bytes A, B, C, D that follow the mode and PID bytes. Pure TypeScript.

import { MalformedResponseError } from "./errors";

/** Two-character upper-case hex, the form PIDs are stored in (`0x0c` → `"0C"`). */
export function pidHex(pid: number): string {
  return pid.toString(16).toUpperCase().padStart(2, "0");
}

/** The PIDs that ask for a supported-PID bitmask. */
export const SUPPORTED_RANGE_PIDS = [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0] as const;

function need(data: ArrayLike<number>, count: number, what: string): void {
  if (data.length < count) throw new MalformedResponseError(`${what} needs ${count} data bytes, got ${data.length}`);
}

/**
 * Decode the bitmask returned for PID `base` (00, 20, 40 …): bit 7 of A is PID base+1, bit 0 of D is base+0x20.
 * Returns the supported PID numbers in ascending order, including base+0x20 when the next range is supported.
 */
export function decodeSupportedPids(base: number, data: ArrayLike<number>): number[] {
  need(data, 4, `Supported PIDs ${pidHex(base)}`);
  const pids: number[] = [];
  for (let byte = 0; byte < 4; byte++) {
    for (let bit = 7; bit >= 0; bit--) {
      if (data[byte] & (1 << bit)) pids.push(base + byte * 8 + (8 - bit));
    }
  }
  return pids;
}

/** True when bit 0 of D says the next range (base+0x20) can be queried. */
export function hasNextRange(data: ArrayLike<number>): boolean {
  return data.length >= 4 && (data[3] & 1) === 1;
}

const word = (d: ArrayLike<number>) => d[0] * 256 + d[1];
const percent = (d: ArrayLike<number>) => Math.round((d[0] * 100) / 255);

interface PidDecoder {
  bytes: number;
  decode: (data: ArrayLike<number>) => number;
}

/** Decoders for the numeric PIDs the scan reads. PID 01 (monitor status) is in `monitors.ts`. */
export const PID_DECODERS: Readonly<Record<number, PidDecoder>> = {
  0x04: { bytes: 1, decode: percent }, // calculated engine load, %
  0x05: { bytes: 1, decode: (d) => d[0] - 40 }, // coolant, °C
  0x06: { bytes: 1, decode: (d) => ((d[0] - 128) * 100) / 128 }, // short-term fuel trim bank 1, %
  0x07: { bytes: 1, decode: (d) => ((d[0] - 128) * 100) / 128 }, // long-term fuel trim bank 1, %
  0x0b: { bytes: 1, decode: (d) => d[0] }, // intake manifold pressure, kPa
  0x0c: { bytes: 2, decode: (d) => word(d) / 4 }, // rpm
  0x0d: { bytes: 1, decode: (d) => d[0] }, // speed, km/h
  0x0e: { bytes: 1, decode: (d) => d[0] / 2 - 64 }, // timing advance, degrees before TDC
  0x10: { bytes: 2, decode: (d) => word(d) / 100 }, // mass air flow, g/s
  0x11: { bytes: 1, decode: percent }, // throttle position, %
  0x1c: { bytes: 1, decode: (d) => d[0] }, // OBD standard (enum)
  0x1f: { bytes: 2, decode: word }, // run time since engine start, s
  0x21: { bytes: 2, decode: word }, // distance with MIL on, km
  0x2f: { bytes: 1, decode: percent }, // fuel level, %
  0x30: { bytes: 1, decode: (d) => d[0] }, // warm-ups since codes cleared (caps at 255)
  0x31: { bytes: 2, decode: word }, // distance since codes cleared, km (caps at 65535)
  0x42: { bytes: 2, decode: (d) => word(d) / 1000 }, // control module voltage, V
  0x4d: { bytes: 2, decode: word }, // time run with MIL on, min
  0x4e: { bytes: 2, decode: word }, // time since codes cleared, min
  0xa6: { bytes: 4, decode: (d) => (d[0] * 2 ** 24 + d[1] * 2 ** 16 + d[2] * 2 ** 8 + d[3]) / 10 }, // odometer, km
};

/** Decode a numeric PID from its data bytes. Throws for an unknown PID or too few bytes. */
export function decodePid(pid: number, data: ArrayLike<number>): number {
  const decoder = PID_DECODERS[pid];
  if (!decoder) throw new MalformedResponseError(`No decoder for PID ${pidHex(pid)}`);
  need(data, decoder.bytes, `PID ${pidHex(pid)}`);
  return decoder.decode(data);
}

/** Saturation values: the real number may be higher (§8.6). */
export const WARMUPS_CAP = 255;
export const DISTANCE_CAP_KM = 65535;

const OBD_STANDARDS: Readonly<Record<number, string>> = {
  1: "OBD-II (CARB)",
  2: "OBD (EPA)",
  3: "OBD and OBD-II",
  4: "OBD-I",
  5: "Not OBD compliant",
  6: "EOBD (Europe)",
  7: "EOBD and OBD-II",
  8: "EOBD and OBD",
  9: "EOBD, OBD and OBD-II",
  10: "JOBD (Japan)",
  11: "JOBD and OBD-II",
  12: "JOBD and EOBD",
  13: "JOBD, EOBD and OBD-II",
};

/** Label for PID 1C, or null when the value isn't in the table. */
export function obdStandardLabel(value: number): string | null {
  return OBD_STANDARDS[value] ?? null;
}
