// Test-drive recorder (team update, idea 2): the old phone stays plugged in during a test drive and the
// recording is turned into plain findings, such as "engine never reached normal temperature".
// Pure TypeScript.

import type { Units } from "../rules/types";

/** One reading taken while driving. Fields the car doesn't support are left out. */
export interface DriveSample {
  /** Milliseconds since the recording started. */
  t: number;
  speedKph?: number;
  rpm?: number;
  coolantC?: number;
  /** Control module voltage (PID 42), close to the battery and charging voltage. */
  moduleV?: number;
  loadPct?: number;
  throttlePct?: number;
  /** Short- and long-term fuel trim, bank 1 (PIDs 06 and 07). Positive means the computer is adding fuel. */
  stftPct?: number;
  ltftPct?: number;
  /** Mass air flow (PID 10), grams per second. */
  mafGs?: number;
}

/** Trouble codes read during the drive. The first check is taken at the start. */
export interface DriveDtcCheck {
  t: number;
  pending: string[];
  stored: string[];
}

export interface DriveRecording {
  schemaVersion: 1;
  startedAt: string;
  durationMs: number;
  samples: DriveSample[];
  dtcChecks: DriveDtcCheck[];
  /** Why recording stopped: the user stopped it, the link dropped, or it hit the time limit. */
  endedBy?: "stopped" | "disconnected" | "time-limit";
}

export type DriveSeverity = "high" | "medium" | "info";

/**
 * One plain-English finding. Wording follows PLAN.md §5: it describes what was measured, never accuses anyone,
 * and `likelyCause` says "often", because a symptom isn't a diagnosis.
 */
export interface DriveFinding {
  id: string;
  severity: DriveSeverity;
  title: string;
  detail: string;
  likelyCause?: string;
  evidence: Array<{ label: string; value: string }>;
}

/** Each rule looks at the whole recording and returns at most one finding. */
export type DriveRule = (recording: DriveRecording, units?: Units) => DriveFinding | null;
