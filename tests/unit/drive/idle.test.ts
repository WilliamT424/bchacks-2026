// Drive rule: unsteady idle (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkIdle } from "@/lib/drive/rules/idle";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 1_000, ...f(i) }));

describe("checkIdle", () => {
  it("flags idle speed swinging by more than 80 rpm", () => {
    // Alternates 600 and 800 rpm: mean 700, population standard deviation 100.
    const finding = checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: i % 2 ? 800 : 600 }))));
    expect(finding).toEqual({
      id: "DRIVE-IDLE",
      severity: "medium",
      title: "Unsteady idle",
      detail:
        "Stopped with the engine running, the engine speed swung by about 100 rpm around 700 rpm. A healthy idle holds within about 50 rpm.",
      likelyCause: "Often a misfire, a vacuum leak or a dirty throttle body.",
      evidence: [
        { label: "Average idle", value: "700 rpm" },
        { label: "Variation (standard deviation)", value: "100 rpm" },
      ],
    });
  });

  it("is quiet for a steady idle, and at exactly 80 rpm of variation", () => {
    expect(checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: 700 + (i % 3) - 1 }))))).toBeNull();
    expect(checkIdle(drive(series(30, (i) => ({ speedKph: 0, rpm: i % 2 ? 780 : 620 }))))).toBeNull();
  });

  it("only uses samples stopped (0 km/h) with the engine above 400 rpm, and needs 20", () => {
    const moving = series(40, (i) => ({ speedKph: 30, rpm: i % 2 ? 2500 : 1500 }));
    expect(checkIdle(drive(moving))).toBeNull();
    const engineOff = series(40, (i) => ({ speedKph: 0, rpm: i % 2 ? 0 : 300 }));
    expect(checkIdle(drive(engineOff))).toBeNull();
    const tooFew = series(19, (i) => ({ speedKph: 0, rpm: i % 2 ? 900 : 500 }));
    expect(checkIdle(drive(tooFew))).toBeNull();
    const noSpeed = series(40, (i) => ({ rpm: i % 2 ? 900 : 500 }));
    expect(checkIdle(drive(noSpeed))).toBeNull();
  });
});
