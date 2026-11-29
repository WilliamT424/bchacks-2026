// Test-drive summary (team update, idea 2): the headline numbers for one recording.
// Pure TypeScript: no React, DOM or Node APIs, no Date.now(), no randomness.

import type { DriveRecording, DriveSample } from "./types";

/** The headline numbers for one recording. */
export interface DriveSummary {
  /** Recording length in whole minutes. */
  minutes: number;
  /** Distance covered, rounded to 0.1 km. */
  distanceKm: number;
  /** Highest speed seen, or null if no sample had a speed. */
  maxSpeedKph: number | null;
  /** Highest coolant temperature seen, or null if no sample had one. */
  maxCoolantC: number | null;
  /** Number of samples. */
  sampleCount: number;
  /** Every code seen in a check's pending or stored lists, once each, sorted. */
  codesSeen: string[];
}

/** One sample per millisecond. */
const MS_PER_HOUR = 3_600_000;

/** Max gap between two samples for the pair to count toward distance, in ms. */
const MAX_PAIR_GAP_MS = 10_000;

/** Distance from a pair of neighbouring samples, or 0 if the pair is skipped. */
function pairDistanceKm(a: DriveSample, b: DriveSample): number {
  if (a.speedKph == null || b.speedKph == null) return 0;
  const gapMs = b.t - a.t;
  if (gapMs > MAX_PAIR_GAP_MS) return 0;
  const meanSpeedKph = (a.speedKph + b.speedKph) / 2;
  return meanSpeedKph * (gapMs / MS_PER_HOUR);
}

export function summarizeDrive(recording: DriveRecording): DriveSummary {
  const samples = recording.samples;

  const minutes = Math.round(recording.durationMs / 60_000);

  let distanceKm = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    distanceKm += pairDistanceKm(samples[i], samples[i + 1]);
  }
  distanceKm = Math.round(distanceKm * 10) / 10;

  let maxSpeedKph: number | null = null;
  let maxCoolantC: number | null = null;
  for (const sample of samples) {
    if (sample.speedKph != null && (maxSpeedKph == null || sample.speedKph > maxSpeedKph)) {
      maxSpeedKph = sample.speedKph;
    }
    if (sample.coolantC != null && (maxCoolantC == null || sample.coolantC > maxCoolantC)) {
      maxCoolantC = sample.coolantC;
    }
  }

  const codes = new Set<string>();
  for (const check of recording.dtcChecks) {
    for (const code of check.pending) codes.add(code);
    for (const code of check.stored) codes.add(code);
  }
  const codesSeen = Array.from(codes).sort();

  return {
    minutes,
    distanceKm,
    maxSpeedKph,
    maxCoolantC,
    sampleCount: samples.length,
    codesSeen,
  };
}