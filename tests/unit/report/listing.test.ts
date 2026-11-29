// The listing summary (issue #113): clean, with codes, and recently cleared.
import { describe, expect, it } from "vitest";
import { listingSummary } from "@/lib/report/listing";
import type { SignedReportPayload } from "@/lib/report/payload";
import { BANNED_WORDS } from "@/lib/rules/copy";

const url = "https://trust-the-trade-in.example/verify/abc123";
const monitors = Object.fromEntries(
  ["a", "b", "c", "d", "e", "f", "g"].map((name) => [name, "complete" as const]),
);

const clean: SignedReportPayload = {
  schemaVersion: 1,
  reportId: "abc123",
  issuedAt: "2026-11-28T18:00:00.000Z",
  scannedAt: "2026-11-28T18:00:00.000Z",
  appVersion: "test",
  demo: false,
  vinFromEcu: "3VWD17AJ9EM359623",
  vinEnteredByUser: null,
  vehicle: { year: 2014, make: "Volkswagen", model: "Jetta" },
  units: "metric",
  odometer: { userKm: 180890, pidKm: null },
  mil: { on: false, dtcCount: 0 },
  dtcs: { stored: [], pending: [], permanent: [] },
  monitors: { ...monitors, unfitted: "unsupported" },
  resetEvidence: { distanceSinceClearedKm: 9000, warmupsSinceCleared: 200, minutesSinceCleared: 9000, distanceWithMilKm: 0 },
  redFlags: [],
  scanComplete: true,
};

const flag = (id: string, severity: "high" | "medium" | "info" = "high") => ({ id, severity, title: id, evidence: [] });

describe("listing summary", () => {
  it("states a clean scan plainly, with the verify link", () => {
    expect(listingSummary(clean, url)).toBe(
      "OBD scan, Nov 28, 2026 (Trust The Trade-in): no fault codes, 7 of 7 self-tests complete, no recent code or battery reset seen.\n" +
        `Check it wasn't edited: ${url}`,
    );
  });

  it("names each fault code once, and the light and other warnings", () => {
    const text = listingSummary(
      {
        ...clean,
        mil: { on: true, dtcCount: 1 },
        dtcs: { stored: ["P0420"], pending: ["P0300"], permanent: ["P0420"] },
        redFlags: [flag("RF-MIL-ON"), flag("RF-RECALLS", "info")],
      },
      url,
    );
    expect(text).toContain("fault codes P0300, P0420, check-engine light on");
    expect(text).toContain("1 warning to read in the report");
    expect(text).not.toContain("no fault codes");
  });

  it("always says when codes were cleared recently, naming the battery too", () => {
    const text = listingSummary(
      { ...clean, monitors: { a: "complete", b: "incomplete" }, redFlags: [flag("RF-CLEARED-RECENT")] },
      url,
    );
    expect(text).toContain("1 of 2 self-tests complete, codes cleared or battery disconnected recently.");
    expect(text).not.toContain("no recent");
  });

  it("claims nothing the scan did not read, marks demo data, and keeps the tone rules", () => {
    const text = listingSummary(
      {
        ...clean,
        demo: true,
        scanComplete: false,
        monitors: {},
        resetEvidence: { distanceSinceClearedKm: null, warmupsSinceCleared: null, minutesSinceCleared: null, distanceWithMilKm: null },
      },
      url,
    );
    expect(text).toMatch(/^DEMO DATA, not a real vehicle\./);
    expect(text).toContain("scan incomplete, no fault codes read, self-tests not reported, reset history not reported");
    for (const word of [...BANNED_WORDS, "perfect"]) expect(text.toLowerCase()).not.toContain(word);
  });
});
