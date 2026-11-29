import { tempText } from "../../rules/format";
import type { Units } from "../../rules/types";
import type { DriveFinding, DriveRecording } from "../types";

export const OVERHEAT_C = 110;

export function checkOverheat(recording: DriveRecording, units: Units = "metric"): DriveFinding | null {
  const temps = recording.samples.flatMap((s) => (s.coolantC === undefined ? [] : [{ t: s.t, c: s.coolantC }]));
  if (temps.length === 0) return null;

  // The first time the peak was reached.
  const peak = temps.reduce((best, s) => (s.c > best.c ? s : best));
  if (peak.c < OVERHEAT_C) return null;

  const minutes = Math.round((peak.t - recording.samples[0].t) / 60000);
  return {
    id: "DRIVE-OVERHEAT",
    severity: "high",
    title: "Engine ran hot",
    detail: `The coolant reached ${tempText(peak.c, units)}, ${minutes} minutes into the drive. Above ${tempText(OVERHEAT_C, units)} risks engine damage.`,
    likelyCause: "Often low coolant, a failing water pump, a stuck thermostat or a blocked radiator.",
    evidence: [{ label: "Highest coolant temperature", value: tempText(peak.c, units) }],
  };
}
