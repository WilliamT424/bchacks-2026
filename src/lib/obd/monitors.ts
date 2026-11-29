// Monitor status since codes were cleared: mode 01 PID 01 (PLAN.md §8.8).
// These are the car's self-tests. After a reset they show "incomplete" until the car has been driven enough.
// Pure TypeScript.

import type { MonitorName, MonitorState } from "../scan/types";
import { MalformedResponseError } from "./errors";

export type MonitorStatus = { state: MonitorState; continuous: boolean };

export interface MonitorReport {
  mil: boolean;
  /** Confirmed emissions-related codes, from byte A. */
  dtcCount: number;
  ignition: "spark" | "compression";
  monitors: Partial<Record<MonitorName, MonitorStatus>>;
}

/** Continuous monitors: available bit in B, incomplete bit 4 higher. */
const CONTINUOUS: ReadonlyArray<[MonitorName, number]> = [
  ["misfire", 0],
  ["fuelSystem", 1],
  ["components", 2],
];

/** Bytes C (available) and D (incomplete), by bit. */
const SPARK: ReadonlyArray<[MonitorName, number]> = [
  ["catalyst", 0],
  ["heatedCatalyst", 1],
  ["evap", 2],
  ["secondaryAir", 3],
  ["acRefrigerant", 4],
  ["o2Sensor", 5],
  ["o2Heater", 6],
  ["egrVvt", 7],
];

/** Diesel: bits 2 and 4 are reserved. */
const COMPRESSION: ReadonlyArray<[MonitorName, number]> = [
  ["nmhcCatalyst", 0],
  ["noxScr", 1],
  ["boostPressure", 3],
  ["exhaustGasSensor", 5],
  ["pmFilter", 6],
  ["egrVvt", 7],
];

function state(available: boolean, incomplete: boolean): MonitorState {
  if (!available) return "unsupported";
  return incomplete ? "incomplete" : "complete";
}

/** Decode the four data bytes A B C D of PID 01. Every monitor for the ignition type is listed. */
export function decodeMonitorStatus(data: ArrayLike<number>): MonitorReport {
  if (data.length < 4) throw new MalformedResponseError(`Monitor status needs 4 data bytes, got ${data.length}`);
  const [a, b, c, d] = [data[0], data[1], data[2], data[3]];
  const ignition = b & 0x08 ? "compression" : "spark";
  const monitors: Partial<Record<MonitorName, MonitorStatus>> = {};
  for (const [name, bit] of CONTINUOUS) {
    monitors[name] = { state: state(Boolean(b & (1 << bit)), Boolean(b & (1 << (bit + 4)))), continuous: true };
  }
  for (const [name, bit] of ignition === "spark" ? SPARK : COMPRESSION) {
    monitors[name] = { state: state(Boolean(c & (1 << bit)), Boolean(d & (1 << bit))), continuous: false };
  }
  return { mil: Boolean(a & 0x80), dtcCount: a & 0x7f, ignition, monitors };
}

/** Names of supported, non-continuous monitors that haven't finished (what RF-MONITORS-INCOMPLETE counts). */
export function incompleteNonContinuous(monitors: Partial<Record<MonitorName, MonitorStatus>>): MonitorName[] {
  return (Object.keys(monitors) as MonitorName[]).filter((name) => {
    const status = monitors[name];
    return status && !status.continuous && status.state === "incomplete";
  });
}
