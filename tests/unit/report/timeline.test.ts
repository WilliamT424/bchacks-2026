import { describe, expect, it } from "vitest";
import type { SignedReportPayload } from "@/lib/report/payload";
import { buildTimeline } from "@/lib/report/timeline";

function report(day: number, stored: string[], over: Partial<SignedReportPayload> = {}): SignedReportPayload {
  const at = `2026-01-${String(day).padStart(2, "0")}T10:00:00.000Z`;
  return {
    schemaVersion: 1,
    reportId: `r${day}`,
    issuedAt: at,
    scannedAt: at,
    appVersion: "test",
    demo: false,
    vinFromEcu: "1HGCM82633A004352",
    vinEnteredByUser: null,
    vehicle: null,
    units: "metric",
    odometer: { userKm: 1000 * day, pidKm: null },
    mil: { on: stored.length > 0, dtcCount: stored.length },
    dtcs: { stored, pending: [], permanent: [] },
    monitors: { catalyst: "complete", evap: "incomplete", egr: "unsupported" },
    resetEvidence: { distanceSinceClearedKm: null, warmupsSinceCleared: null, minutesSinceCleared: null, distanceWithMilKm: null },
    redFlags: [],
    scanComplete: true,
    ...over,
  };
}

describe("buildTimeline", () => {
  it("orders by scan date and says which codes are new, came back or are missing", () => {
    const entries = buildTimeline([report(3, ["P0420", "P0300"]), report(1, ["P0420"]), report(2, ["P0171"])]);
    expect(entries.map((e) => e.reportId)).toEqual(["r1", "r2", "r3"]);
    expect(entries[0].changes).toBeNull();
    expect(entries[1].changes).toEqual({ first: ["P0171"], stayed: [], again: [], missing: ["P0420"] });
    expect(entries[2].changes).toEqual({ first: ["P0300"], stayed: [], again: ["P0420"], missing: ["P0171"] });
    expect(entries[0].selfTests).toEqual({ complete: 1, incomplete: 1 });
  });

  it("shows unread values as unavailable and never calls an unread code gone", () => {
    const unread = report(2, [], { scanComplete: false, odometer: { userKm: 0, pidKm: null }, monitors: {} });
    const entries = buildTimeline([report(1, ["P0420"]), unread, report(3, ["P0420"])]);
    expect(entries[1]).toMatchObject({ codes: null, changes: null, selfTests: null, odometer: { userKm: null, pidKm: null } });
    expect(entries[2].changes).toMatchObject({ stayed: ["P0420"], again: [] });

    const partial = buildTimeline([report(1, ["P0420"]), report(2, ["P0171"], { scanComplete: false })]);
    expect(partial[1].changes).toMatchObject({ first: ["P0171"], missing: [] });
  });

  it("keeps both reports of a scan signed twice", () => {
    const again = report(2, ["P0420"], { reportId: "r2b", issuedAt: "2026-01-05T10:00:00.000Z" });
    const entries = buildTimeline([report(1, []), again, report(2, ["P0420"])]);
    expect(entries.map((e) => [e.reportId, e.sameScan])).toEqual([
      ["r1", false],
      ["r2", false],
      ["r2b", true],
    ]);
    expect(entries[2].changes).toEqual(entries[1].changes);
  });
});
