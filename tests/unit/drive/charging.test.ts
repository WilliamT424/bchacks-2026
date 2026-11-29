// Drive rule: charging voltage while the engine runs (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkCharging } from "@/lib/drive/rules/charging";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: samples.length ? samples[samples.length - 1].t : 0,
  samples,
  dtcChecks: [],
});
/** One sample every 30 s, engine running at 1500 rpm unless `f` says otherwise. */
const series = (count: number, f: (i: number) => Partial<DriveSample>): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 30_000, rpm: 1500, ...f(i) }));

describe("checkCharging", () => {
  it("is quiet at a healthy 14.1 V", () => {
    expect(checkCharging(drive(series(20, () => ({ moduleV: 14.1 }))))).toBeNull();
  });

  it("flags over-charging above 15.0 V first", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 5 ? 15.3 : i === 6 ? 12.0 : 14.2 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Charging voltage too high",
      detail: "While the engine ran, the voltage reached 15.3 V. Normal is 13.5–14.8 V.",
      likelyCause: "Often a faulty voltage regulator in the alternator.",
      evidence: [{ label: "Highest voltage", value: "15.3 V" }],
    });
  });

  it("flags a drop below 12.8 V with when it happened", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 10 ? 12.4 : 14.0 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Battery voltage dropped while driving",
      detail: "The voltage fell to 12.4 V 5 minutes into the drive. Normal is 13.5–14.8 V with the engine running.",
      likelyCause: "Often a weak alternator or a loose belt.",
      evidence: [
        { label: "Lowest voltage", value: "12.4 V" },
        { label: "Average voltage", value: "13.9 V" },
      ],
    });
  });

  it("flags a low average below 13.2 V", () => {
    expect(checkCharging(drive(series(20, () => ({ moduleV: 13.0 }))))).toEqual({
      id: "DRIVE-CHARGING",
      severity: "medium",
      title: "Charging voltage low",
      detail: "While the engine ran, the voltage averaged 13.0 V. Normal is 13.5–14.8 V.",
      likelyCause: "Often a weak alternator or a worn battery.",
      evidence: [{ label: "Average voltage", value: "13.0 V" }],
    });
  });

  it("uses the exact lines: 15.0 V and 12.8 V are fine, 13.2 V average is fine", () => {
    expect(checkCharging(drive(series(20, (i) => ({ moduleV: i === 3 ? 15.0 : i === 4 ? 12.8 : 13.25 }))))).toBeNull();
  });

  it("ignores readings with the engine off or below 500 rpm, and needs 10 running readings", () => {
    const off = series(20, () => ({ rpm: 0, moduleV: 12.1 }));
    expect(checkCharging(drive(off))).toBeNull();
    const fewRunning = [...series(9, () => ({ moduleV: 12.0 })), ...series(5, () => ({ rpm: 400, moduleV: 12.0 }))];
    expect(checkCharging(drive(fewRunning))).toBeNull();
  });
});
