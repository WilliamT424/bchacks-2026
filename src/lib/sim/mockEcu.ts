// A simulated ELM327 adapter plugged into a scenario car (PLAN.md §9.1).
//
// `respond(command)` returns the lines the adapter would print before its `>` prompt: headers on, ISO-TP
// multi-frame where needed, `NO DATA` for anything the car doesn't support. Because answers are encoded from
// the scenario, every scenario round-trips: scanning it gives back its own facts.
// Pure TypeScript.

import type { MonitorName } from "../scan/types";
import { DISTANCE_CAP_KM, WARMUPS_CAP, SUPPORTED_RANGE_PIDS } from "../obd/pids";
import type { Scenario, ScenarioEcu, ScenarioValues } from "./scenario";

type ValueKey = keyof ScenarioValues;

const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const word = (n: number) => {
  const v = Math.max(0, Math.min(0xffff, Math.round(n)));
  return [v >> 8, v & 0xff];
};

/** Mode 01 PID → the scenario value it reports and how to encode it (inverse of pids.ts). */
const ENCODERS: Readonly<Record<number, { key: ValueKey; encode: (v: number) => number[] }>> = {
  0x04: { key: "loadPct", encode: (v) => [clampByte((v * 255) / 100)] },
  0x05: { key: "coolantC", encode: (v) => [clampByte(v + 40)] },
  0x0c: { key: "rpm", encode: (v) => word(v * 4) },
  0x06: { key: "stftPct", encode: (v) => [clampByte((v * 128) / 100 + 128)] },
  0x07: { key: "ltftPct", encode: (v) => [clampByte((v * 128) / 100 + 128)] },
  0x0d: { key: "speedKph", encode: (v) => [clampByte(v)] },
  0x10: { key: "mafGs", encode: (v) => word(v * 100) },
  0x11: { key: "throttlePct", encode: (v) => [clampByte((v * 255) / 100)] },
  0x1f: { key: "runtimeS", encode: word },
  0x21: { key: "milDistanceKm", encode: word },
  0x2f: { key: "fuelPct", encode: (v) => [clampByte((v * 255) / 100)] },
  0x30: { key: "clearedWarmups", encode: (v) => [clampByte(Math.min(v, WARMUPS_CAP))] },
  0x31: { key: "clearedDistanceKm", encode: (v) => word(Math.min(v, DISTANCE_CAP_KM)) },
  0x42: { key: "moduleV", encode: (v) => word(v * 1000) },
  0x4d: { key: "milMinutes", encode: word },
  0x4e: { key: "clearedMinutes", encode: word },
  0xa6: {
    key: "odometerKm",
    encode: (v) => {
      const n = Math.round(v * 10);
      return [Math.floor(n / 2 ** 24) & 0xff, Math.floor(n / 2 ** 16) & 0xff, Math.floor(n / 2 ** 8) & 0xff, n & 0xff];
    },
  },
};

/** Freeze-frame PIDs (mode 02) → freeze-frame field. */
const FREEZE_ENCODERS: Readonly<Record<number, (f: NonNullable<ScenarioEcu["freezeFrame"]>) => number[]>> = {
  0x04: (f) => ENCODERS[0x04].encode(f.loadPct),
  0x05: (f) => ENCODERS[0x05].encode(f.coolantC),
  0x0c: (f) => ENCODERS[0x0c].encode(f.rpm),
  0x0d: (f) => ENCODERS[0x0d].encode(f.speedKph),
};

const CONTINUOUS_BITS: ReadonlyArray<[MonitorName, number]> = [
  ["misfire", 0],
  ["fuelSystem", 1],
  ["components", 2],
];
const SPARK_BITS: ReadonlyArray<[MonitorName, number]> = [
  ["catalyst", 0],
  ["heatedCatalyst", 1],
  ["evap", 2],
  ["secondaryAir", 3],
  ["acRefrigerant", 4],
  ["o2Sensor", 5],
  ["o2Heater", 6],
  ["egrVvt", 7],
];
const COMPRESSION_BITS: ReadonlyArray<[MonitorName, number]> = [
  ["nmhcCatalyst", 0],
  ["noxScr", 1],
  ["boostPressure", 3],
  ["exhaustGasSensor", 5],
  ["pmFilter", 6],
  ["egrVvt", 7],
];

/** Encode a DTC string such as `P0420` into its two bytes (inverse of dtc.ts). */
export function encodeDtc(code: string): [number, number] {
  const letter = "PCBU".indexOf(code[0]);
  const first = Number(code[1]);
  const second = parseInt(code[2], 16);
  return [(letter << 6) | (first << 4) | second, parseInt(code.slice(3), 16)];
}

/** Split a payload into ISO-TP frames (PCI byte first). No padding, as in the Appendix B transcripts. */
export function toIsoTpFrames(payload: readonly number[]): number[][] {
  if (payload.length <= 7) return [[payload.length, ...payload]];
  const frames: number[][] = [[0x10 | (payload.length >> 8), payload.length & 0xff, ...payload.slice(0, 6)]];
  let seq = 1;
  for (let i = 6; i < payload.length; i += 7) {
    frames.push([0x20 | seq, ...payload.slice(i, i + 7)]);
    seq = (seq + 1) & 0x0f;
  }
  return frames;
}

const hex = (b: number) => b.toString(16).toUpperCase().padStart(2, "0");

function header29(id: string): string {
  const offset = parseInt(id, 16) - 0x7e8;
  const address = offset === 0 ? 0x10 : offset === 1 ? 0x18 : 0x10 + offset * 8;
  return `18DAF1${hex(address & 0xff)}`;
}

/** A change to a running car, e.g. while playing back a test drive. */
export interface EcuUpdate {
  values?: ScenarioValues;
  mil?: boolean;
  stored?: string[];
  pending?: string[];
}

export class MockEcu {
  private echo = true;
  private spaces = true;
  private searched = false;
  private followers: Array<{ ecuId: string; next: () => EcuUpdate | null }> = [];
  /** A private copy, so `update()` never changes the shared scenario objects. */
  readonly scenario: Scenario;

  constructor(scenario: Scenario) {
    this.scenario = structuredClone(scenario);
  }

  /** Change one ECU's state while the car is "running". Values are merged; code lists are replaced. */
  update(ecuId: string, change: EcuUpdate): void {
    const ecu = this.scenario.ecus.find((e) => e.id === ecuId);
    if (!ecu) throw new Error(`No ECU ${ecuId} in ${this.scenario.id}`);
    if (change.values) ecu.values = { ...ecu.values, ...change.values };
    if (change.mil !== undefined) ecu.mil = change.mil;
    if (change.stored) ecu.stored = [...change.stored];
    if (change.pending) ecu.pending = [...change.pending];
  }

  /**
   * Re-read one ECU's state from `next` before every OBD answer, e.g. to play a scripted test drive
   * (sim/drives.ts). Returns a function that stops following.
   */
  follow(ecuId: string, next: () => EcuUpdate | null): () => void {
    const follower = { ecuId, next };
    this.followers.push(follower);
    return () => {
      this.followers = this.followers.filter((f) => f !== follower);
    };
  }

  /**
   * The lines the adapter prints for one command, or `null` when it prints nothing at all
   * (no adapter in reach). Includes the echoed command while echo is on, like a real ELM327.
   */
  respond(command: string): string[] | null {
    const cmd = command.trim().toUpperCase().replace(/\s+/g, "");
    if (this.scenario.adapter.behavior?.failInit === "NO_ADAPTER") return null;
    const echoLine = this.echo ? [cmd] : [];
    const lines = cmd.startsWith("AT") ? this.at(cmd) : this.obd(cmd);
    return [...echoLine, ...lines];
  }

  private at(cmd: string): string[] {
    const { adapter } = this.scenario;
    if (cmd === "ATZ") {
      this.echo = true;
      this.spaces = true;
      this.searched = false;
      return ["", adapter.version];
    }
    if (cmd === "ATI") return [adapter.version];
    if (cmd === "ATE0" || cmd === "ATE1") {
      this.echo = cmd === "ATE1";
      return ["OK"];
    }
    if (cmd === "ATS0" || cmd === "ATS1") {
      this.spaces = cmd === "ATS1";
      return ["OK"];
    }
    if (cmd === "ATDPN") return [`A${adapter.protocol}`];
    if (cmd === "ATRV") return [`${adapter.voltage.toFixed(1)}V`];
    if (cmd === "AT@1") return ["OBDII to RS232 Interpreter"];
    if (/^AT(L[01]|H[01]|SP0|AT[012]|CAF[01]|ST[0-9A-F]{2})$/.test(cmd)) return ["OK"];
    return ["?"];
  }

  private obd(cmd: string): string[] {
    const searching = this.searched ? [] : ["SEARCHING..."];
    this.searched = true;
    if (this.scenario.adapter.behavior?.failInit === "UNABLE_TO_CONNECT") return [...searching, "UNABLE TO CONNECT"];
    if (!/^[0-9A-F]{2,6}$/.test(cmd) || cmd.length % 2 !== 0) return ["?"];
    for (const { ecuId, next } of this.followers) {
      const change = next();
      if (change) this.update(ecuId, change);
    }

    const mode = parseInt(cmd.slice(0, 2), 16);
    const pid = cmd.length >= 4 ? parseInt(cmd.slice(2, 4), 16) : null;
    const lines: string[] = [];
    this.scenario.ecus.forEach((ecu, index) => {
      const payload = this.answer(ecu, index === 0, mode, pid);
      if (payload) lines.push(...toIsoTpFrames(payload).map((frame) => this.format(ecu.id, frame)));
    });
    return [...searching, ...(lines.length > 0 ? lines : ["NO DATA"])];
  }

  private format(id: string, frame: number[]): string {
    const head = this.scenario.adapter.protocol === "7" || this.scenario.adapter.protocol === "9" ? header29(id) : id;
    if (!this.spaces) return head + frame.map(hex).join("");
    const headTokens = head.length === 8 ? head.match(/../g)!.join(" ") : head;
    return [headTokens, ...frame.map(hex)].join(" ");
  }

  private answer(ecu: ScenarioEcu, primary: boolean, mode: number, pid: number | null): number[] | null {
    if (mode === 0x01 && pid !== null) return this.mode01(ecu, pid);
    if (mode === 0x02 && pid !== null) return this.mode02(ecu, primary, pid);
    if (mode === 0x03) return dtcPayload(0x43, ecu.stored);
    if (mode === 0x07) return dtcPayload(0x47, ecu.pending);
    if (mode === 0x0a) return ecu.supportsPermanent ? dtcPayload(0x4a, ecu.permanent) : [0x7f, 0x0a, 0x11];
    if (mode === 0x09 && primary) {
      if (pid === 0x02 && this.scenario.vehicle.vin) {
        return [0x49, 0x02, 0x01, ...Array.from(this.scenario.vehicle.vin, (c) => c.charCodeAt(0))];
      }
      if (pid === 0x00) return [0x49, 0x00, 0x40, 0x00, 0x00, 0x00]; // only the VIN (09 02) is supported
    }
    return null;
  }

  private mode01(ecu: ScenarioEcu, pid: number): number[] | null {
    const supported = supportedSet(ecu);
    if ((SUPPORTED_RANGE_PIDS as readonly number[]).includes(pid)) {
      if (pid !== 0 && !supported.has(pid)) return null;
      const mask = [0, 0, 0, 0];
      for (let p = pid + 1; p <= pid + 0x20; p++) {
        if (supported.has(p)) mask[Math.floor((p - pid - 1) / 8)] |= 0x80 >> ((p - pid - 1) % 8);
      }
      return [0x41, pid, ...mask];
    }
    if (!supported.has(pid)) return null;
    if (pid === 0x01) return [0x41, 0x01, ...monitorBytes(ecu)];
    const encoder = ENCODERS[pid];
    const value = encoder ? ecu.values[encoder.key] : undefined;
    return encoder && value !== undefined ? [0x41, pid, ...encoder.encode(value)] : null;
  }

  private mode02(ecu: ScenarioEcu, primary: boolean, pid: number): number[] | null {
    const frame = ecu.freezeFrame;
    if (pid === 0x02) {
      if (!frame && !primary) return null;
      return [0x42, 0x02, 0x00, ...(frame ? encodeDtc(frame.dtc) : [0x00, 0x00])];
    }
    const encode = FREEZE_ENCODERS[pid];
    return frame && encode ? [0x42, pid, 0x00, ...encode(frame)] : null;
  }
}

/** The ECU's supported PIDs plus the range PIDs (20, 40, …) that lead to them. */
function supportedSet(ecu: ScenarioEcu): Set<number> {
  const set = new Set(ecu.supportedPids.map((p) => parseInt(p, 16)));
  const highest = Math.max(0, ...set);
  for (const base of SUPPORTED_RANGE_PIDS) if (base > 0 && highest > base) set.add(base);
  return set;
}

function dtcPayload(response: number, codes: readonly string[]): number[] {
  return [response, codes.length, ...codes.flatMap(encodeDtc)];
}

/** Bytes A B C D of PID 01 (inverse of monitors.ts). */
function monitorBytes(ecu: ScenarioEcu): number[] {
  const a = (ecu.mil ? 0x80 : 0) | Math.min(0x7f, ecu.stored.length);
  let b = ecu.ignition === "compression" ? 0x08 : 0;
  let c = 0;
  let d = 0;
  for (const [name, bit] of CONTINUOUS_BITS) {
    const state = ecu.monitors[name];
    if (state && state !== "unsupported") b |= 1 << bit;
    if (state === "incomplete") b |= 1 << (bit + 4);
  }
  for (const [name, bit] of ecu.ignition === "compression" ? COMPRESSION_BITS : SPARK_BITS) {
    const state = ecu.monitors[name];
    if (state && state !== "unsupported") c |= 1 << bit;
    if (state === "incomplete") d |= 1 << bit;
  }
  return [a, b, c, d];
}
