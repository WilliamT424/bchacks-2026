// Idle against rolling snapshots from one drive (issue #169).
import { describe, it, expect } from "vitest";
import { compareSnapshots } from "@/lib/drive/snapshots";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";
import { getDemoDrive, syntheticDrive } from "@/lib/sim/drives";

const drive = (samples: DriveSample[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 0,
  samples,
  dtcChecks: [],
});
const stopped = (t: number, extra: Partial<DriveSample> = {}): DriveSample => ({ t, speedKph: 0, rpm: 700, ...extra });
const moving = (t: number, speedKph: number, extra: Partial<DriveSample> = {}): DriveSample => ({ t, speedKph, rpm: 1800, ...extra });
const demo = (id: string) => syntheticDrive(getDemoDrive(id)!);

describe("compareSnapshots", () => {
  it("takes the first idle reading and the fastest reading after it", () => {
    const { idle, rolling } = compareSnapshots(
      drive([moving(0, 120), { t: 1000, speedKph: 0, rpm: 0 }, stopped(2000), moving(3000, 40), moving(4000, 90), moving(5000, 60), stopped(6000)]),
    );
    expect(idle?.t).toBe(2000);
    expect(rolling?.t).toBe(4000);
  });

  it("shows changed and unchanged values from the demo drives", () => {
    const civic = compareSnapshots(demo("clean-civic-drive"));
    expect(civic.rows[0]).toEqual({ label: "Coolant temperature", idle: "15 °C", rolling: "59 °C", change: "Up 44 °C" });

    const jetta = compareSnapshots(demo("cleared-jetta-drive"));
    expect(jetta.omitted).toEqual([]);
    expect(jetta.rows.find((r) => r.label === "Short-term fuel trim")).toEqual({
      label: "Short-term fuel trim",
      idle: "1.6%",
      rolling: "1.6%",
      change: "No change",
    });
  });

  it("works out the change from the values as shown", () => {
    const recording = drive([
      stopped(0, { coolantC: 80, moduleV: 14.14, stftPct: 2.3 }),
      moving(1000, 80, { coolantC: 81, moduleV: 14.06, stftPct: -1.6 }),
    ]);
    expect(compareSnapshots(recording, "imperial").rows.map((r) => [r.idle, r.rolling, r.change])).toEqual([
      ["176 °F", "178 °F", "Up 2 °F"],
      ["14.1 V", "14.1 V", "No change"],
      ["2.3%", "-1.6%", "Down 3.9 points"],
    ]);
  });

  it("leaves out a value either snapshot lacks, and says which", () => {
    const { rows, omitted } = compareSnapshots(
      drive([stopped(0, { coolantC: 90, moduleV: 14 }), moving(1000, 60, { coolantC: 90, stftPct: 1 })]),
    );
    expect(rows.map((r) => r.label)).toEqual(["Coolant temperature"]);
    expect(omitted).toEqual([
      { label: "Charging voltage", reason: "Not read while rolling." },
      { label: "Short-term fuel trim", reason: "Not read at idle." },
      { label: "Long-term fuel trim", reason: "Not read at idle or while rolling." },
    ]);
  });

  it("compares nothing without both an idle and a later rolling reading", () => {
    for (const samples of [[], [moving(0, 50), stopped(1000)], [stopped(0), moving(1000, 10)], [{ t: 0, speedKph: 0 }, moving(1000, 50)]]) {
      const comparison = compareSnapshots(drive(samples));
      expect(comparison.rolling).toBeNull();
      expect(comparison.rows).toEqual([]);
      expect(comparison.omitted).toEqual([]);
    }
  });
});
