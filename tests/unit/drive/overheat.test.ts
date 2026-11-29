// Drive rule: engine ran hot (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkOverheat } from "@/lib/drive/rules/overheat";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});

describe("checkOverheat", () => {
  it("flags coolant at 112 °C with when it happened", () => {
    const samples: DriveSample[] = [
      { t: 0, coolantC: 60 },
      { t: 240_000, coolantC: 95 },
      { t: 480_000, coolantC: 112 },
      { t: 600_000, coolantC: 104 },
    ];
    expect(checkOverheat(drive(samples))).toEqual({
      id: "DRIVE-OVERHEAT",
      severity: "high",
      title: "Engine ran hot",
      detail: "The coolant reached 112 °C, 8 minutes into the drive. Above 110 °C risks engine damage.",
      likelyCause: "Often low coolant, a failing water pump, a stuck thermostat or a blocked radiator.",
      evidence: [{ label: "Highest coolant temperature", value: "112 °C" }],
    });
  });

  it("uses 110 °C as the line", () => {
    expect(checkOverheat(drive([{ t: 0, coolantC: 109 }]))).toBeNull();
    expect(checkOverheat(drive([{ t: 0, coolantC: 110 }]))?.severity).toBe("high");
  });

  it("counts minutes from the first sample of the recording, and reports the first time the peak was hit", () => {
    const samples: DriveSample[] = [
      { t: 60_000, rpm: 800 },
      { t: 180_000, coolantC: 115 },
      { t: 300_000, coolantC: 115 },
    ];
    expect(checkOverheat(drive(samples))?.detail).toBe(
      "The coolant reached 115 °C, 2 minutes into the drive. Above 110 °C risks engine damage.",
    );
  });

  it("is quiet without coolant readings", () => {
    expect(checkOverheat(drive([{ t: 0, rpm: 900 }]))).toBeNull();
    expect(checkOverheat(drive([]))).toBeNull();
  });
});
