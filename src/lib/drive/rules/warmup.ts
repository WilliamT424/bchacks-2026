import type { DriveFinding, DriveRecording } from "../types";

export function checkWarmup(recording: DriveRecording): DriveFinding | null {
  const temps = recording.samples.filter((s) => s.coolantC !== undefined);

  if (temps.length < 2) {
    return null;
  }

  const start = temps[0].t;
  const lengthMs = temps[temps.length - 1].t - start;
  const max = Math.max(...temps.map((s) => s.coolantC!));
  const minutes = Math.round(lengthMs / 60000);

  if (lengthMs >= 600000 && max < 75) {
    return {
      id: "DRIVE-WARMUP",
      severity: "medium",
      title: "Engine never reached normal temperature",
      detail: `During a ${minutes}-minute drive the coolant only reached ${max} °C. A warm engine normally runs at 85–105 °C.`,
      likelyCause: "Often a thermostat stuck open.",
      evidence: [
        { label: "Highest coolant temperature", value: `${max} °C` },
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
      detail: `The coolant took ${m} minutes to reach 80 °C.`,
      likelyCause: "Can be a thermostat opening early, or a very cold day.",
      evidence: [{ label: "Time to 80 °C", value: `${m} min` }],
    };
  }

  return null;
}