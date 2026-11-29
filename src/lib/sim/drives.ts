// Scripted demo drives for the test-drive recorder (team update, idea 2).
//
// DEMO DATA: invented drives of the demo cars, used until the team records a real one. Each drive is a function
// of drive time, so it can be used two ways:
// - `syntheticDrive(drive)` builds the whole DriveRecording at once, for instant playback.
// - `attachDemoDrive(ecu, drive, clock)` makes the mock car follow the script, so the real recorder
//   (drive/recorder.ts) records it live over the mock transport, on a sped-up clock from `demoClock()`.
// Pure TypeScript.

import type { DriveDtcCheck, DriveRecording, DriveSample } from "../drive/types";
import type { MockEcu } from "./mockEcu";
import type { ScenarioValues } from "./scenario";

export interface DriveFrame {
  values: ScenarioValues;
  pending: string[];
  stored: string[];
}

export interface DemoDrive {
  id: string;
  title: string;
  description: string;
  /** The demo car (sim/scenarios.ts) and the ECU the script drives. */
  scenarioId: string;
  ecuId: string;
  durationMs: number;
  /** The car's state `tMs` milliseconds into the drive. */
  at(tMs: number): DriveFrame;
}

const MIN = 60_000;

/** Linear interpolation through [seconds, value] keyframes. */
function keyframes(points: ReadonlyArray<readonly [number, number]>): (tMs: number) => number {
  return (tMs) => {
    const s = tMs / 1000;
    if (s <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [s1, v1] = points[i];
      const [s0, v0] = points[i - 1];
      if (s <= s1) return v0 + ((v1 - v0) * (s - s0)) / (s1 - s0);
    }
    return points[points.length - 1][1];
  };
}

/** City stop-and-go, then highway, then back into town. */
const speedProfile = keyframes([
  [0, 0], [60, 0], [90, 45], [150, 50], [165, 0], [180, 0], [210, 50], [240, 60], [270, 100],
  [600, 100], [630, 50], [690, 40], [705, 0], [720, 0], [840, 0],
]);

/** Engine values that follow the speed: idle, cruising, accelerating. */
function engineAt(tMs: number) {
  const speed = Math.round(speedProfile(tMs));
  const accelerating = speedProfile(tMs + 5000) > speed + 2;
  const rpm = speed === 0 ? 700 : Math.round(900 + speed * 16);
  const loadPct = speed === 0 ? 20 : accelerating ? 60 : speed >= 80 ? 42 : 32;
  const throttlePct = speed === 0 ? 0 : accelerating ? 35 : speed >= 80 ? 18 : 12;
  const mafGs = Math.round((rpm * loadPct) / 600) / 10; // roughly 2.3 g/s at idle, 17 g/s at highway
  return { speedKph: speed, rpm, loadPct, throttlePct, mafGs };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The hero Jetta on its test drive. The engine is already warm from the scan. Once the car has cruised on the
 * highway, the catalyst self-test runs again and P0420 comes back as a pending code after 9 minutes: the fault that
 * was cleared before the sale returns.
 */
const heroTestDrive: DemoDrive = {
  id: "cleared-jetta-drive",
  title: "The fault comes back",
  description: "2014 Jetta, 12-minute test drive. P0420 returns as a pending code after 9 minutes.",
  scenarioId: "cleared-jetta",
  ecuId: "7E8",
  durationMs: 12 * MIN,
  at(tMs) {
    return {
      values: {
        ...engineAt(tMs),
        coolantC: Math.round(90 - 7 * Math.exp(-tMs / (2 * MIN))),
        moduleV: speedProfile(tMs) >= 80 ? 13.95 : 14.09,
        stftPct: 1.6,
        ltftPct: 2.3,
      },
      pending: tMs >= 9 * MIN ? ["P0420"] : [],
      stored: [],
    };
  },
};

/**
 * The clean Civic: the scan found nothing, but on a cold November test drive the engine never gets past 68 °C,
 * and the car sets P0128 (coolant below thermostat temperature) after 8 minutes. Often a thermostat stuck open.
 */
const civicThermostatDrive: DemoDrive = {
  id: "clean-civic-drive",
  title: "Clean scan, cold engine",
  description: "2017 Civic, 14-minute drive from a cold start. The coolant stays near 68 °C; P0128 appears after 8 minutes.",
  scenarioId: "clean-civic",
  ecuId: "7E8",
  durationMs: 14 * MIN,
  at(tMs) {
    return {
      values: {
        ...engineAt(tMs),
        coolantC: Math.round(68 - 53 * Math.exp(-tMs / (2.5 * MIN))),
        moduleV: speedProfile(tMs) >= 80 ? 14.12 : 14.28,
        stftPct: round1(-0.8),
        ltftPct: round1(1.6),
      },
      pending: tMs >= 8 * MIN ? ["P0128"] : [],
      stored: [],
    };
  },
};

export const DEMO_DRIVES: readonly DemoDrive[] = [heroTestDrive, civicThermostatDrive];

export function getDemoDrive(id: string): DemoDrive | undefined {
  return DEMO_DRIVES.find((drive) => drive.id === id);
}

const SAMPLE_FIELDS = ["speedKph", "rpm", "coolantC", "moduleV", "loadPct", "throttlePct", "stftPct", "ltftPct", "mafGs"] as const;

/** The whole drive as a recording: one sample every `stepMs`, codes checked every `dtcEveryMs` from the start. */
export function syntheticDrive(
  drive: DemoDrive,
  options: { stepMs?: number; dtcEveryMs?: number; startedAt?: string } = {},
): DriveRecording {
  const stepMs = options.stepMs ?? 1000;
  const dtcEveryMs = options.dtcEveryMs ?? MIN;
  const samples: DriveSample[] = [];
  const dtcChecks: DriveDtcCheck[] = [];
  for (let t = 0; t <= drive.durationMs; t += stepMs) {
    const frame = drive.at(t);
    const sample: DriveSample = { t };
    for (const field of SAMPLE_FIELDS) {
      const value = frame.values[field];
      if (value !== undefined) sample[field] = value;
    }
    samples.push(sample);
  }
  for (let t = 0; t <= drive.durationMs; t += dtcEveryMs) {
    const frame = drive.at(t);
    dtcChecks.push({ t, pending: [...frame.pending], stored: [...frame.stored] });
  }
  return {
    schemaVersion: 1,
    startedAt: options.startedAt ?? "2026-11-28T20:00:00.000Z",
    durationMs: drive.durationMs,
    samples,
    dtcChecks,
    endedBy: "stopped",
  };
}

/**
 * A clock that runs `speed` times faster than `now`, starting from `now()`. Give the same clock to
 * `attachDemoDrive` and to `recordDrive({ now })`, so a 12-minute drive plays in 12 / speed minutes.
 */
export function demoClock(speed: number, now: () => number = Date.now): () => number {
  const start = now();
  return () => start + (now() - start) * speed;
}

/** Make the mock car follow the drive script on `clock`. Returns a function that stops it. */
export function attachDemoDrive(ecu: MockEcu, drive: DemoDrive, clock: () => number): () => void {
  const start = clock();
  return ecu.follow(drive.ecuId, () => {
    const frame = drive.at(Math.min(drive.durationMs, clock() - start));
    return { values: frame.values, pending: frame.pending, stored: frame.stored };
  });
}
