import { tempText } from "../../rules/format";
import type { Units } from "../../rules/types";
import type { DriveFinding, DriveRecording } from "../types";

/** An engine still below WARM_C after WARMUP_MS of driving hasn't reached normal temperature. */
export const WARM_C = 75;
export const WARMUP_MS = 10 * 60_000;

export function checkWarmup(recording: DriveRecording, units: Units = "metric"): DriveFinding | null {
  const temps = recording.samples.filter((s) => s.coolantC !== undefined);

  if (temps.length < 2) {
    return null;
  }

  const start = temps[0].t;
  const lengthMs = temps[temps.length - 1].t - start;
  const max = Math.max(...temps.map((s) => s.coolantC!));
  const minutes = Math.round(lengthMs / 60000);

  if (lengthMs >= WARMUP_MS && max < WARM_C) {
    return {
      id: "DRIVE-WARMUP",
      severity: "medium",
      title: "Engine never reached normal temperature",
      detail: `During a ${minutes}-minute drive the coolant only reached ${tempText(max, units)}. A warm engine normally runs at ${units === "imperial" ? "185–221 °F" : "85–105 °C"}.`,
      likelyCause: "Often a thermostat stuck open.",
      evidence: [
        { label: "Highest coolant temperature", value: tempText(max, units) },
        { label: "Drive length", value: `${minutes} min` },
      ],
    };
  }

  const first80 = temps.find((s) => s.coolantC !== undefined && s.coolantC! >= 80);
  if (first80 && first80.t - start > 900000) {
    const m = Math.round((first80.t - start) / 60000);
    return {
      id: "DRIVE-WARMUP",
      severity: "info",
      title: "Engine slow to warm up",
      detail: `The coolant took ${m} minutes to reach ${tempText(80, units)}.`,
      likelyCause: "Can be a thermostat opening early, or a very cold day.",
      evidence: [{ label: `Time to ${tempText(80, units)}`, value: `${m} min` }],
    };
  }

  return null;
}