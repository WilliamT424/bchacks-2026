// Window sticker (issue #48): facts and one neutral line, demo clearly marked.
import { describe, expect, it } from "vitest";
import { STICKER_LINE, stickerView } from "@/app/verify/[reportId]/sticker/stickerView";
import type { SignedReportPayload } from "@/lib/report/payload";

const report = (over: Partial<SignedReportPayload> = {}): SignedReportPayload => ({
  schemaVersion: 1,
  reportId: "r1",
  issuedAt: "2026-11-20T18:00:00.000Z",
  scannedAt: "2026-11-20T17:30:00.000Z",
  appVersion: "test",
  demo: false,
  vinFromEcu: "3VWD17AJ5EM123456",
  vinEnteredByUser: null,
  vehicle: { year: 2014, make: "Volkswagen", model: "Jetta", trim: "SE" },
  units: "metric",
  odometer: { userKm: 145000, pidKm: null },
  mil: { on: false, dtcCount: 0 },
  dtcs: { stored: [], pending: [], permanent: ["P0420"] },
  monitors: {},
  resetEvidence: { distanceSinceClearedKm: 15, warmupsSinceCleared: 2, minutesSinceCleared: 25, distanceWithMilKm: 0 },
  redFlags: [],
  scanComplete: true,
  ...over,
});

describe("stickerView", () => {
  it("shows the vehicle, the VIN the car reported and the scan date", () => {
    const s = stickerView(report(), "en-US");
    expect(s.vehicle).toBe("2014 Volkswagen Jetta SE");
    expect(s.vin).toBe("3VWD17AJ5EM123456");
    expect(s.scanned).toBe("November 20, 2026");
    expect(s.demo).toBe(false);
  });

  it("leaves off a VIN that was only typed in", () => {
    const s = stickerView(report({ vinFromEcu: null, vinEnteredByUser: "3VWD17AJ5EM123456" }));
    expect(s.vin).toBeNull();
  });

  it("names a vehicle it could not identify and marks demo scans", () => {
    const s = stickerView(report({ vehicle: null, demo: true }));
    expect(s.vehicle).toBe("Vehicle not identified");
    expect(s.demo).toBe(true);
  });

  it("uses one neutral line that judges nothing", () => {
    expect(stickerView(report()).line).toBe(STICKER_LINE);
    expect(STICKER_LINE).not.toMatch(/clean|good|bad|safe|problem|cleared|warning|pass/i);
  });
});
