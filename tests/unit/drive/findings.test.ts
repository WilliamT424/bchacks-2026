// The scripted demo drives give their findings, both instantly and through the live recorder.
import { describe, expect, it } from "vitest";
import { demoDriveForVin, recordDemoDrive } from "@/lib/drive/demoRun";
import { driveFindings } from "@/lib/drive/findings";
import { getDemoDrive, syntheticDrive } from "@/lib/sim/drives";
import { getScenario } from "@/lib/sim/scenarios";

const hero = getDemoDrive("cleared-jetta-drive")!;
const civic = getDemoDrive("clean-civic-drive")!;
const ids = (drive: typeof hero) => driveFindings(syntheticDrive(drive)).map((f) => f.id);

describe("driveFindings on the demo drives", () => {
  it("finds the code that comes back on the hero car, and nothing else", () => {
    expect(ids(hero)).toEqual(["DRIVE-CODES"]);
  });

  it("lists the cold engine after the code on the Civic", () => {
    expect(ids(civic)).toEqual(["DRIVE-CODES", "DRIVE-WARMUP"]);
  });
});

describe("demoDriveForVin", () => {
  it("matches a demo car by its VIN, and nothing else", () => {
    expect(demoDriveForVin(getScenario("cleared-jetta")!.vehicle.vin)).toBe(hero);
    expect(demoDriveForVin("NOT-A-DEMO-VIN")).toBeUndefined();
    expect(demoDriveForVin(null)).toBeUndefined();
  });
});

describe("recordDemoDrive", () => {
  it("records the whole hero drive through the mock car and finds the returning code", async () => {
    const recording = await recordDemoDrive(hero, { signal: new AbortController().signal, speed: 240, intervalMs: 0 });
    expect(recording.endedBy).toBe("time-limit");
    expect(driveFindings(recording).map((f) => f.id)).toEqual(["DRIVE-CODES"]);
  }, 20_000);

  it("keeps what it has when stopped early", async () => {
    const controller = new AbortController();
    let samples = 0;
    const recording = await recordDemoDrive(hero, {
      signal: controller.signal,
      speed: 30,
      intervalMs: 0,
      onSample: () => ++samples === 3 && controller.abort(),
    });
    expect(recording.endedBy).toBe("stopped");
    expect(recording.samples).toHaveLength(3);
  });
});
