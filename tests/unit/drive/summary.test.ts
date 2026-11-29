// Test-drive summary: the headline numbers for one recording (team update, idea 2).
import { describe, it, expect } from "vitest";
import { summarizeDrive } from "@/lib/drive/summary";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[], extra: Partial<DriveRecording> = {}): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 0,
  samples,
  dtcChecks: [],
  ...extra,
});
const at60 = (count: number): DriveSample[] => Array.from({ length: count }, (_, i) => ({ t: i * 5_000, speedKph: 60 }));

describe("summarizeDrive", () => {
  it("handles an empty recording", () => {
    expect(summarizeDrive(drive([]))).toEqual({
      minutes: 0,
      distanceKm: 0,
      maxSpeedKph: null,
      maxCoolantC: null,
      sampleCount: 0,
      codesSeen: [],
    });
  });

  it("rounds the duration to whole minutes and distance to 0.1 km", () => {
    // 121 samples, 5 s apart, at 60 km/h = 10 minutes = 10 km
    const summary = summarizeDrive(drive(at60(121), { durationMs: 600_000 }));
    expect(summary.minutes).toBe(10);
    expect(summary.distanceKm).toBe(10);
    expect(summary.sampleCount).toBe(121);
    expect(summarizeDrive(drive(at60(5))).distanceKm).toBe(0.3);
  });

  it("averages the two speeds of each pair", () => {
    expect(summarizeDrive(drive([{ t: 0, speedKph: 0 }, { t: 10_000, speedKph: 72 }])).distanceKm).toBe(0.1);
  });

  it("skips pairs with a missing speed or a gap over 10 s", () => {
    expect(summarizeDrive(drive([{ t: 0, speedKph: 100 }, { t: 10_001, speedKph: 100 }])).distanceKm).toBe(0);
    expect(summarizeDrive(drive([{ t: 0, speedKph: 100 }, { t: 5_000 }, { t: 10_000, speedKph: 100 }])).distanceKm).toBe(0);
  });

  it("finds the highest speed and coolant temperature, ignoring missing values", () => {
    const summary = summarizeDrive(drive([{ t: 0, speedKph: 30 }, { t: 1_000, coolantC: -5 }, { t: 2_000, speedKph: 0 }]));
    expect(summary.maxSpeedKph).toBe(30);
    expect(summary.maxCoolantC).toBe(-5);
  });

  it("lists every code seen once, sorted", () => {
    const dtcChecks = [
      { t: 0, pending: ["P0420"], stored: [] },
      { t: 60_000, pending: ["P0171"], stored: ["P0420"] },
    ];
    expect(summarizeDrive(drive([], { dtcChecks })).codesSeen).toEqual(["P0171", "P0420"]);
  });
});
