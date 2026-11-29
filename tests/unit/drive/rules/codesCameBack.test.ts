// Drive rule: a fault code came back during the drive (team update, idea 2).
import { describe, it, expect } from "vitest";
import { codesCameBack } from "@/lib/drive/rules/codesCameBack";
import type { DriveDtcCheck, DriveRecording } from "@/lib/drive/types";

const drive = (dtcChecks: DriveDtcCheck[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: dtcChecks.length ? dtcChecks[dtcChecks.length - 1].t : 0,
  samples: [],
  dtcChecks,
});
/** One code check per minute for `count` checks; `at` lists the check indices that carry `codes`. */
const checks = (count: number, at: number[], codes: string[]): DriveDtcCheck[] =>
  Array.from({ length: count }, (_, i) => ({ t: i * 60_000, pending: [], stored: at.includes(i) ? codes : [] }));

describe("codesCameBack", () => {
  it("flags a code absent at the start but read later (hero: P0420)", () => {
    const finding = codesCameBack(drive(checks(5, [4], ["P0420"])));
    expect(finding).not.toBeNull();
    expect(finding?.severity).toBe("high");
    expect(finding?.evidence).toContainEqual({ label: "Code", value: "P0420" });
    expect(finding?.evidence).toContainEqual({ label: "First seen in check", value: "4" });
    expect(finding?.evidence).toContainEqual({ label: "Time", value: "240000 ms" });
  });

  it("says nothing when every check reads the same codes (clean)", () => {
    expect(codesCameBack(drive(checks(5, [0, 1, 2, 3, 4], ["P0117"])))).toBeNull();
  });

  it("says nothing when the code was present at the start and throughout", () => {
    expect(codesCameBack(drive(checks(5, [0, 2, 4], ["P0420"])))).toBeNull();
  });

  it("is quiet when there are fewer than two code checks", () => {
    expect(codesCameBack(drive([]))).toBeNull();
    expect(codesCameBack(drive([{ t: 0, pending: [], stored: ["P0420"] }]))).toBeNull();
  });
});
