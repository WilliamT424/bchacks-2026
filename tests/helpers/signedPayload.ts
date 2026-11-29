// A small, valid signed report payload for view tests. Override only what a test cares about.
import { SignedReportPayloadSchema, type SignedReportPayload } from "@/lib/report/payload";

export function signedPayload(over: Partial<SignedReportPayload> = {}): SignedReportPayload {
  return SignedReportPayloadSchema.parse({
    schemaVersion: 1,
    reportId: "aaaaaaaaaaaaaaaaaaaaaa",
    issuedAt: "2026-11-28T12:00:00.000Z",
    scannedAt: "2026-11-28T12:00:00.000Z",
    appVersion: "0.0.0",
    demo: false,
    vinFromEcu: "3VWD17AJ9EM359623",
    vinEnteredByUser: null,
    vehicle: { year: 2014, make: "Volkswagen", model: "Jetta" },
    units: "metric",
    odometer: { userKm: 180890, pidKm: null },
    mil: { on: false, dtcCount: 0 },
    dtcs: { stored: [], pending: [], permanent: ["P0420"] },
    monitors: { catalyst: "incomplete" },
    resetEvidence: { distanceSinceClearedKm: 15, warmupsSinceCleared: 2, minutesSinceCleared: 25, distanceWithMilKm: 0 },
    redFlags: [],
    scanComplete: true,
    ...over,
  });
}
