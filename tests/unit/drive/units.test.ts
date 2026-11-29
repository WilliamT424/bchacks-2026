import { describe, expect, it } from "vitest";
import { driveFindings } from "@/lib/drive/findings";
import { checkOverheat } from "@/lib/drive/rules/overheat";
import { checkWarmup } from "@/lib/drive/rules/warmup";
import type { DriveRecording } from "@/lib/drive/types";
import { DEMO_DRIVES, syntheticDrive } from "@/lib/sim/drives";

const recording = (readings: Array<[number, number]>): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T12:00:00.000Z",
  durationMs: readings[readings.length - 1]![0],
  samples: readings.map(([t, coolantC]) => ({ t, coolantC })),
  dtcChecks: [],
});

describe("imperial wording (#28)", () => {
  it("writes the overheat finding in °F", () => {
    const finding = checkOverheat(recording([[0, 90], [120_000, 115]]), "imperial");
    expect(finding?.detail).toContain("239 °F");
    expect(JSON.stringify(finding)).not.toContain("°C");
  });

  it("writes both warm-up findings in °F", () => {
    const cold = checkWarmup(recording([[0, 20], [720_000, 68]]), "imperial");
    expect(cold?.detail).toContain("154 °F. A warm engine normally runs at 185–221 °F.");
    const slow = checkWarmup(recording([[0, 20], [960_000, 85]]), "imperial");
    expect(slow?.detail).toContain("to reach 176 °F");
    expect(JSON.stringify([cold, slow])).not.toContain("°C");
  });

  it("passes the units through to every rule", () => {
    const civic = DEMO_DRIVES.find((d) => d.scenarioId === "clean-civic")!;
    const findings = driveFindings(syntheticDrive(civic), "imperial");
    expect(findings.length).toBeGreaterThan(0);
    expect(JSON.stringify(findings)).not.toContain("°C");
  });
});
