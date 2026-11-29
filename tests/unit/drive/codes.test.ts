// Drive rule: a warning code came back during the drive (team update, idea 2).
import { describe, it, expect } from "vitest";
import { checkCodesDuringDrive } from "@/lib/drive/rules/codes";
import type { DriveDtcCheck, DriveRecording } from "@/lib/drive/types";

const drive = (dtcChecks: DriveDtcCheck[]): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 900_000,
  samples: [],
  dtcChecks,
});

describe("checkCodesDuringDrive", () => {
  it("flags a code that appeared after the start", () => {
    const finding = checkCodesDuringDrive(
      drive([
        { t: 0, pending: [], stored: [] },
        { t: 300_000, pending: [], stored: [] },
        { t: 420_000, pending: ["P0420"], stored: [] },
        { t: 600_000, pending: ["P0420"], stored: [] },
      ]),
    );
    expect(finding).toEqual({
      id: "DRIVE-CODES",
      severity: "high",
      title: "A warning code came back during the drive",
      detail: "P0420 appeared during the drive, the first 7 minutes in. The car hadn't reported it at the start.",
      evidence: [{ label: "P0420", value: "first seen at 7 min" }],
    });
  });

  it("lists several new codes in the order they appeared, pending or stored", () => {
    const finding = checkCodesDuringDrive(
      drive([
        { t: 60_000, pending: ["P0171"], stored: [] },
        { t: 240_000, pending: ["P0171", "P0300"], stored: [] },
        { t: 540_000, pending: ["P0300"], stored: ["P0301"] },
      ]),
    );
    expect(finding).toEqual({
      id: "DRIVE-CODES",
      severity: "high",
      title: "Warning codes came back during the drive",
      detail: "P0300, P0301 appeared during the drive, the first 3 minutes in. The car hadn't reported them at the start.",
      evidence: [
        { label: "P0300", value: "first seen at 3 min" },
        { label: "P0301", value: "first seen at 8 min" },
      ],
    });
  });

  it("ignores codes that were already there at the start, pending or stored", () => {
    expect(
      checkCodesDuringDrive(
        drive([
          { t: 0, pending: ["P0442"], stored: ["P0171"] },
          { t: 300_000, pending: ["P0171"], stored: ["P0442"] },
        ]),
      ),
    ).toBeNull();
  });

  it("needs a start check and at least one later check", () => {
    expect(checkCodesDuringDrive(drive([]))).toBeNull();
    expect(checkCodesDuringDrive(drive([{ t: 0, pending: ["P0420"], stored: [] }]))).toBeNull();
  });
});
