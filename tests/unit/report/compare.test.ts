// Protects the handover comparison (issue #43): same VIN, new and gone codes, a reset since the report,
// the odometer change, and neutral wording.
import { describe, expect, it } from "vitest";
import { HANDOVER_DEMO_SCAN } from "@/lib/demo";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { compareWithReport } from "@/lib/report/compare";
import { buildSignedPayload } from "@/lib/report/payload";
import { heroScan, makeAppraisal } from "../../helpers/fixtures";

const opts = { reportId: "R1", issuedAt: "2026-11-28T02:00:00.000Z", appVersion: "test", units: "metric" as const, showOffer: false };
const report = buildSignedPayload(makeAppraisal(), opts);
const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");

describe("compareWithReport", () => {
  it("lists what changed on the hero car's handover demo scan", () => {
    const c = compareWithReport(report, HANDOVER_DEMO_SCAN);
    expect(c).toMatchObject({
      sameVin: true,
      newCodes: ["P0456"],
      goneCodes: [],
      clearedSince: true,
      odometerChangeKm: 240,
      odometerSource: "entered",
    });
    expect(c.summary).toEqual([
      "The car's fault memory was reset after the report was made (codes cleared or the battery disconnected).",
      "New since the report: P0456 (very small leak in the fuel vapor system).",
      "Driven 240 km since the report (from the entered readings).",
    ]);
    for (const line of c.summary) expect(line).not.toMatch(BANNED);
  });

  it("says nothing changed for the same scan", () => {
    const c = compareWithReport(report, heroScan);
    expect(c).toMatchObject({ sameVin: true, newCodes: [], goneCodes: [], clearedSince: false, odometerChangeKm: 0 });
    expect(c.summary).toContain("Same car, and no change in fault codes since the report.");
  });

  it("flags a different VIN, gone codes and a lower odometer", () => {
    const other = {
      ...heroScan,
      vin: { value: "1HGCM82633A004352", source: "obd" as const, checkDigitValid: true },
      dtcs: [],
      odometer: { pidKm: null, userKm: 170000 },
    };
    const c = compareWithReport(report, other);
    expect(c.sameVin).toBe(false);
    expect(c.goneCodes).toEqual(["P0420"]);
    expect(c.summary[0]).toMatch(/may be a different car/);
    expect(c.summary.some((l) => /No longer reported: P0420/.test(l))).toBe(true);
    expect(c.summary.some((l) => /reads 10,890 km less/.test(l))).toBe(true);
  });

  it("can't compare the VIN or the reset when the car doesn't report them", () => {
    const noVin = { ...heroScan, vin: { value: null, source: null, checkDigitValid: null }, sinceCleared: { ...heroScan.sinceCleared, distanceKm: null, warmups: null } };
    const c = compareWithReport(report, noVin);
    expect(c.sameVin).toBeNull();
    expect(c.clearedSince).toBeNull();
  });
});
