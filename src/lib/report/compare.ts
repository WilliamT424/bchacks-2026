// Handover re-scan compared with a signed report (issue #43): is it still the same car, in the same state?
// The signed payload keeps its own copy of the scan facts, so a new scan can be checked against it even
// after the appraisal has been scanned again. Neutral wording: what changed, never why (PLAN.md §5, §16.7).
// Pure and isomorphic.
import { distanceText } from "../rules/format";
import { plainForCode } from "../rules/plain";
import { codesUnread, flaggedCodesUnread } from "../rules/unread";
import type { ScanResult } from "../scan/types";
import type { SignedReportPayload } from "./payload";

export type HandoverComparison = {
  scannedBefore: string;
  scannedAfter: string;
  // null when either scan has no VIN read from the engine computer.
  sameVin: boolean | null;
  vinBefore: string | null;
  vinAfter: string | null;
  // Codes in any memory (stored, pending, permanent).
  newCodes: string[];
  goneCodes: string[];
  // true when a reset counter went down, so the fault memory was reset after the report. null if unknown.
  clearedSince: boolean | null;
  // Distance between the two scans: from the engine computer when both have it, else the entered readings.
  odometerChangeKm: number | null;
  odometerSource: "engine-computer" | "entered" | null;
  // Plain sentences for the screen, most important first.
  summary: string[];
};

const allCodes = (d: { stored: string[]; pending: string[]; permanent: string[] }) => new Set([...d.stored, ...d.pending, ...d.permanent]);

// What the comparison reads from the newer scan, so it can also be taken from a newer signed report.
export type ScanFacts = {
  vin: Pick<ScanResult["vin"], "value" | "source">;
  dtcs: Array<{ code: string }>;
  sinceCleared: Pick<ScanResult["sinceCleared"], "distanceKm" | "warmups">;
  odometer: ScanResult["odometer"];
  finishedAt: string;
  // For codesUnread. Left out by callers that only have the codes.
  complete?: boolean;
  errors?: ScanResult["errors"];
};

export function compareWithReport(report: SignedReportPayload, scan: ScanFacts): HandoverComparison {
  const vinAfter = scan.vin.source === "obd" ? scan.vin.value : null;
  const vinBefore = report.vinFromEcu;
  const sameVin = vinBefore && vinAfter ? vinBefore === vinAfter : null;

  const before = allCodes(report.dtcs);
  const after = new Set(scan.dtcs.map((d) => d.code));
  const newCodes = [...after].filter((c) => !before.has(c)).sort();
  // A code missing from a scan that didn't read every code has not gone away (issue #155).
  const unreadBefore = flaggedCodesUnread(report.redFlags);
  const unreadAfter = codesUnread({ complete: scan.complete ?? false, errors: scan.errors ?? [] });
  const goneCodes = unreadAfter ? [] : [...before].filter((c) => !after.has(c)).sort();

  const r = report.resetEvidence;
  const wentDown = (b: number | null, a: number | null) => (b !== null && a !== null ? a < b : null);
  const signals = [wentDown(r.distanceSinceClearedKm, scan.sinceCleared.distanceKm), wentDown(r.warmupsSinceCleared, scan.sinceCleared.warmups)];
  const clearedSince = signals.includes(true) ? true : signals.includes(false) ? false : null;

  let odometerChangeKm: number | null = null;
  let odometerSource: HandoverComparison["odometerSource"] = null;
  if (report.odometer.pidKm !== null && scan.odometer.pidKm !== null) {
    odometerChangeKm = scan.odometer.pidKm - report.odometer.pidKm;
    odometerSource = "engine-computer";
  } else if (report.odometer.userKm > 0 && scan.odometer.userKm > 0) {
    odometerChangeKm = scan.odometer.userKm - report.odometer.userKm;
    odometerSource = "entered";
  }

  const units = report.units;
  const named = (codes: string[]) => codes.map((c) => `${c} (${plainForCode(c).title})`).join(", ");
  const summary: string[] = [];
  if (sameVin === false) summary.push(`The VIN read from the car (${vinAfter}) is not the one in the report (${vinBefore}). This may be a different car.`);
  if (sameVin === null) summary.push("The VIN couldn't be compared, because one of the scans has no VIN from the engine computer.");
  if (clearedSince) summary.push("The car's fault memory was reset after the report was made (codes cleared or the battery disconnected).");
  if (unreadBefore || unreadAfter) summary.push("Some checks couldn't be read, so the fault codes can't be fully compared. Scan the car again.");
  if (newCodes.length) summary.push(`New since the report: ${named(newCodes)}.`);
  if (goneCodes.length) summary.push(`No longer reported: ${named(goneCodes)}.`);
  if (odometerChangeKm !== null) {
    const how = odometerSource === "entered" ? " (from the entered readings)" : "";
    summary.push(
      odometerChangeKm < 0
        ? `The odometer reads ${distanceText(-odometerChangeKm, units)} less than in the report${how}. Check the readings.`
        : `Driven ${distanceText(odometerChangeKm, units)} since the report${how}.`,
    );
  }
  if (sameVin === true && !unreadBefore && !unreadAfter && !clearedSince && !newCodes.length && !goneCodes.length) summary.push("Same car, and no change in fault codes since the report.");

  return { scannedBefore: report.scannedAt, scannedAfter: scan.finishedAt, sameVin, vinBefore, vinAfter, newCodes, goneCodes, clearedSince, odometerChangeKm, odometerSource, summary };
}
