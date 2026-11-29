// Headline numbers for one recorded drive. Pure TypeScript.
import type { DriveRecording } from "./types";

export interface DriveSummary {
  minutes: number;
  distanceKm: number;
  maxSpeedKph: number | null;
  maxCoolantC: number | null;
  sampleCount: number;
  codesSeen: string[];
}

export function summarizeDrive(recording: DriveRecording): DriveSummary {
  const { samples } = recording;

  let km = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    // A long gap means readings were lost; don't guess the distance across it.
    if (a.speedKph === undefined || b.speedKph === undefined || b.t - a.t > 10_000) continue;
    km += ((a.speedKph + b.speedKph) / 2) * ((b.t - a.t) / 3_600_000);
  }

  const max = (values: Array<number | undefined>) => {
    const present = values.filter((v) => v !== undefined);
    return present.length ? Math.max(...present) : null;
  };

  return {
    minutes: Math.round(recording.durationMs / 60_000),
    distanceKm: Math.round(km * 10) / 10,
    maxSpeedKph: max(samples.map((s) => s.speedKph)),
    maxCoolantC: max(samples.map((s) => s.coolantC)),
    sampleCount: samples.length,
    codesSeen: [...new Set(recording.dtcChecks.flatMap((c) => [...c.pending, ...c.stored]))].sort(),
  };
}
