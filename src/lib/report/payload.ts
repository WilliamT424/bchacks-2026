// Signed scan report payload: what a buyer can check was not changed after the scan reached the
// server. Facts from the car's own computer, never the customer's name, offer math only on request.
// Pure (types only from server modules), so the browser can validate the shape too.
import { z } from "zod/v4";
import type { Appraisal } from "../db/appraisals";
import { MonitorStateSchema } from "../scan/types";

export const REPORT_PAYLOAD_VERSION = 1;

const nullableNumber = z.number().nullable();

export const SignedReportPayloadSchema = z.strictObject({
  schemaVersion: z.literal(REPORT_PAYLOAD_VERSION),
  reportId: z.string(),
  issuedAt: z.string(),
  scannedAt: z.string(),
  appVersion: z.string(),
  // true when the scan came from the built-in demo car, not a real vehicle.
  demo: z.boolean(),
  // Read from the engine computer (Mode 09). A typed VIN is kept apart and is not evidence.
  vinFromEcu: z.string().nullable(),
  vinEnteredByUser: z.string().nullable(),
  // typedByHand: the appraiser entered it; it was not decoded from the car's VIN.
  vehicle: z
    .strictObject({ year: z.number(), make: z.string(), model: z.string(), trim: z.string().optional(), typedByHand: z.boolean().optional() })
    .nullable(),
  units: z.enum(["imperial", "metric"]),
  odometer: z.strictObject({ userKm: z.number(), pidKm: nullableNumber }),
  mil: z.strictObject({ on: z.boolean(), dtcCount: z.number() }),
  dtcs: z.strictObject({ stored: z.array(z.string()), pending: z.array(z.string()), permanent: z.array(z.string()) }),
  monitors: z.record(z.string(), MonitorStateSchema),
  resetEvidence: z.strictObject({
    distanceSinceClearedKm: nullableNumber,
    warmupsSinceCleared: nullableNumber,
    minutesSinceCleared: nullableNumber,
    distanceWithMilKm: nullableNumber,
  }),
  redFlags: z.array(
    z.strictObject({
      id: z.string(),
      severity: z.enum(["high", "medium", "info"]),
      title: z.string(),
      evidence: z.array(z.strictObject({ label: z.string(), value: z.string() })),
    }),
  ),
  scanComplete: z.boolean(),
  // The door-jamb VIN and whether it matches vinFromEcu (null when the car reported no VIN). Optional, so
  // reports signed before it existed still validate and verify (issue #42).
  bodyVin: z.strictObject({ value: z.string(), source: z.enum(["barcode", "typed"]), matchesEcu: z.boolean().nullable() }).optional(),
  // The adapter log the scan carried (issue #47): its SHA-256 (hex, over the canonical JSON of the lines), how
  // many lines, and whether the decoded values matched it. Optional, so older reports still verify.
  rawLog: z.strictObject({ sha256: z.string(), lines: z.number(), check: z.enum(["consistent", "mismatch"]) }).optional(),
  // Condition photos (issue #46): each photo's id and the SHA-256 (hex) of its stored bytes. Optional, so
  // older reports still verify. The verify page fetches each photo and checks it against its hash.
  photos: z.array(z.strictObject({ id: z.string(), sha256: z.string(), mediaType: z.string(), label: z.string().optional() })).optional(),
  offer: z
    .strictObject({ currency: z.string(), base: z.number(), suggested: z.number(), deduction: z.number(), explanation: z.array(z.string()) })
    .optional(),
});
export type SignedReportPayload = z.infer<typeof SignedReportPayloadSchema>;

export type PayloadOptions = {
  reportId: string;
  issuedAt: string;
  appVersion: string;
  units: "imperial" | "metric";
  showOffer: boolean;
  // From issueSignedReport, which hashes the log on the server. Left out when the scan has no log.
  rawLog?: { sha256: string; lines: number; check: "consistent" | "mismatch" };
  // From issueSignedReport, which reads the stored photos. Left out (or empty) when there are none.
  photos?: Array<{ id: string; sha256: string; mediaType: string; label?: string }>;
};

const sortedUnique = (codes: string[]) => [...new Set(codes)].sort();

// Fields are picked one by one: nothing from the appraisal rides along unless it's listed here.
export function buildSignedPayload(appraisal: Appraisal, opts: PayloadOptions): SignedReportPayload {
  const scan = appraisal.scan;
  if (!scan) throw new Error("buildSignedPayload needs a scan");
  const byKind = (kind: "stored" | "pending" | "permanent") => sortedUnique(scan.dtcs.filter((d) => d.kind === kind).map((d) => d.code));
  const monitors: Record<string, z.infer<typeof MonitorStateSchema>> = {};
  for (const [name, status] of Object.entries(scan.monitors)) if (status) monitors[name] = status.state;
  const v = appraisal.vehicle;
  const tradeIn = appraisal.estimate?.tradeIn;

  const payload: SignedReportPayload = {
    schemaVersion: REPORT_PAYLOAD_VERSION,
    reportId: opts.reportId,
    issuedAt: opts.issuedAt,
    scannedAt: scan.finishedAt,
    appVersion: opts.appVersion,
    demo: scan.transport === "mock",
    vinFromEcu: scan.vin.source === "obd" ? scan.vin.value : null,
    vinEnteredByUser: scan.vin.source === "manual" ? scan.vin.value : null,
    vehicle: v ? { year: v.year, make: v.make, model: v.model, ...(v.trim ? { trim: v.trim } : {}), ...(v.source === "manual" ? { typedByHand: true } : {}) } : null,
    units: opts.units,
    odometer: { userKm: appraisal.userOdometerKm, pidKm: scan.odometer.pidKm },
    mil: { on: scan.mil.on, dtcCount: scan.mil.dtcCount },
    dtcs: { stored: byKind("stored"), pending: byKind("pending"), permanent: byKind("permanent") },
    monitors,
    resetEvidence: {
      distanceSinceClearedKm: scan.sinceCleared.distanceKm,
      warmupsSinceCleared: scan.sinceCleared.warmups,
      minutesSinceCleared: scan.sinceCleared.minutes,
      distanceWithMilKm: scan.withMil.distanceKm,
    },
    redFlags: (appraisal.redFlags ?? []).map((r) => ({
      id: r.id,
      severity: r.severity,
      title: r.title,
      evidence: r.evidence.map((e) => ({ label: e.label, value: e.value })),
    })),
    scanComplete: scan.complete,
  };
  if (appraisal.bodyVin) {
    const ecu = payload.vinFromEcu;
    payload.bodyVin = { value: appraisal.bodyVin.value, source: appraisal.bodyVin.source, matchesEcu: ecu ? ecu === appraisal.bodyVin.value : null };
  }
  if (opts.rawLog) payload.rawLog = opts.rawLog;
  if (opts.photos?.length) payload.photos = opts.photos;
  // A guessed base value is never put on a signed or shared report: only a value the dealer entered.
  if (opts.showOffer && tradeIn && tradeIn.baseSource !== "estimated" && appraisal.estimate) {
    payload.offer = {
      currency: appraisal.estimate.currency,
      base: tradeIn.base,
      suggested: tradeIn.suggested,
      deduction: tradeIn.deduction,
      explanation: tradeIn.explanation,
    };
  }
  return SignedReportPayloadSchema.parse(payload);
}
