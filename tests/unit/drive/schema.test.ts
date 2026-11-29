// Checks a saved drive recording before the app trusts it (team update, idea 2).
import { describe, it, expect } from "vitest";
import { parseDriveRecording } from "@/lib/drive/schema";

const valid = {
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 2_000,
  samples: [
    { t: 0, speedKph: 0, rpm: 700, coolantC: -10, moduleV: 14.1, loadPct: 20, throttlePct: 15, stftPct: -1.5, ltftPct: 2, mafGs: 3 },
    { t: 1_000 },
  ],
  dtcChecks: [{ t: 0, pending: ["P0420"], stored: [] }],
  endedBy: "stopped",
};

describe("parseDriveRecording", () => {
  it("returns a valid recording unchanged", () => {
    expect(parseDriveRecording(valid)).toEqual(valid);
    expect(parseDriveRecording(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });

  it("allows endedBy to be left out", () => {
    const { endedBy, ...open } = valid;
    expect(endedBy).toBe("stopped");
    expect(parseDriveRecording(open)).toEqual(open);
  });

  it("drops fields it doesn't know", () => {
    expect(parseDriveRecording({ ...valid, customerName: "x", samples: [{ t: 0, extra: 1 }] })).toEqual({
      ...valid,
      samples: [{ t: 0 }],
    });
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a string", "{}"],
    ["another schema version", { ...valid, schemaVersion: 2 }],
    ["a missing sample list", { ...valid, samples: undefined }],
    ["a negative duration", { ...valid, durationMs: -1 }],
    ["a sample without t", { ...valid, samples: [{ speedKph: 5 }] }],
    ["a negative t", { ...valid, samples: [{ t: -1 }] }],
    ["a text reading", { ...valid, samples: [{ t: 0, rpm: "700" }] }],
    ["a NaN reading", { ...valid, samples: [{ t: 0, rpm: NaN }] }],
    ["a check without stored codes", { ...valid, dtcChecks: [{ t: 0, pending: [] }] }],
    ["an unknown end reason", { ...valid, endedBy: "crashed" }],
  ])("returns null for %s", (_name, input) => {
    expect(parseDriveRecording(input)).toBeNull();
  });
});
