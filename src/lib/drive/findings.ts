// All the drive rules over one recording, most serious first. Pure TypeScript.
import type { Units } from "../rules/types";
import { checkCharging } from "./rules/charging";
import { checkCodesDuringDrive } from "./rules/codes";
import { checkFuelTrim } from "./rules/fuelTrim";
import { checkIdle } from "./rules/idle";
import { checkOverheat } from "./rules/overheat";
import { checkWarmup } from "./rules/warmup";
import type { DriveFinding, DriveRecording, DriveRule, DriveSeverity } from "./types";

const RULES: readonly DriveRule[] = [checkCodesDuringDrive, checkOverheat, checkCharging, checkFuelTrim, checkWarmup, checkIdle];

const ORDER: Record<DriveSeverity, number> = { high: 0, medium: 1, info: 2 };

// `units` only changes the wording; readings and thresholds stay metric.
export function driveFindings(recording: DriveRecording, units: Units = "metric"): DriveFinding[] {
  return RULES.map((rule) => rule(recording, units))
    .filter((finding) => finding !== null)
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}
