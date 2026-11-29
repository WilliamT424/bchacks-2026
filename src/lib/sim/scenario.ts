// Demo-car scenarios (PLAN.md §9.1). A scenario describes a car's state in plain terms; `MockEcu` turns it into
// the exact text an ELM327 adapter would print, so demo mode runs the same parser and scan code as a real car.
// Pure TypeScript.

import type { MonitorName, MonitorState } from "../scan/types";

export type ScenarioValues = Partial<{
  loadPct: number;
  coolantC: number;
  rpm: number;
  speedKph: number;
  runtimeS: number;
  fuelPct: number;
  moduleV: number;
  odometerKm: number;
  milDistanceKm: number;
  milMinutes: number;
  clearedDistanceKm: number;
  clearedWarmups: number;
  clearedMinutes: number;
  /** Read during a test drive (drive/recorder.ts). */
  throttlePct: number;
  stftPct: number;
  ltftPct: number;
  mafGs: number;
}>;

export interface ScenarioEcu {
  /** 11-bit response id: `7E8` engine, `7E9` transmission. */
  id: string;
  /** Mode 01 PIDs the ECU answers, as two-character hex. Range PIDs (20, 40, …) are derived, not listed. */
  supportedPids: string[];
  /** false → answers `7F 0A 11` to mode 0A. */
  supportsPermanent: boolean;
  mil: boolean;
  ignition: "spark" | "compression";
  stored: string[];
  pending: string[];
  permanent: string[];
  /** Monitors left out are unsupported. */
  monitors: Partial<Record<MonitorName, MonitorState>>;
  values: ScenarioValues;
  freezeFrame?: { dtc: string; rpm: number; coolantC: number; speedKph: number; loadPct: number };
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
  hero?: boolean;
  adapter: {
    version: string;
    protocol: "6" | "7" | "8" | "9";
    voltage: number;
    behavior?: {
      failInit?: "UNABLE_TO_CONNECT" | "NO_ADAPTER";
      disconnectAfterCommands?: number;
      latencyMs?: [number, number];
      fragment?: boolean;
    };
  };
  vehicle: { vin: string | null; userOdometerKm: number; engineRunning: boolean };
  ecus: ScenarioEcu[];
  /** Fixture ids for the server-side mocks (vPIC, recalls, diagnosis, parts). */
  fixtures: { vpic: string; recalls: string; diagnosis: string; parts: string };
}
