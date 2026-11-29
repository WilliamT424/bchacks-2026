// Before and after a repair (issue #115): two signed reports of the same car, compared. It says what the car's
// computer reported each time, never what work was done. "Repair proof" is claimed only when codes went away and
// nothing about the newer scan could explain that by itself (a fresh reset, unfinished self-tests, a partial scan).
// Pure; the caller checks both signatures first.
import { distanceText } from "../rules/format";
import { MONITOR_PLAIN, plainForCode } from "../rules/plain";
import { flaggedCodesUnread } from "../rules/unread";
import { MONITOR_NAMES } from "../scan/types";
import { compareWithReport } from "./compare";
import type { SignedReportPayload } from "./payload";

export type RepairProof = {
  beforeScannedAt: string;
  proven: boolean;
  demo: boolean;
  goneCodes: string[];
  newCodes: string[];
  // Plain sentences for the screen, most important first.
  lines: string[];
};

export type RepairRefusal = "no_vin" | "different_vin" | "demo_mix" | "not_earlier";

export const REPAIR_REFUSALS: Record<RepairRefusal, string> = {
  no_vin: "These reports can't be compared: one has no VIN read from the car.",
  different_vin: "These reports can't be compared: the VINs read from the car don't match.",
  demo_mix: "A demo report can't be compared with a report of a real car.",
  not_earlier: "The other report is not from an earlier scan.",
};

export function repairRefusal(before: SignedReportPayload, after: SignedReportPayload): RepairRefusal | null {
  if (!before.vinFromEcu || !after.vinFromEcu) return "no_vin";
  if (before.vinFromEcu !== after.vinFromEcu) return "different_vin";
  if (before.demo !== after.demo) return "demo_mix";
  return Date.parse(before.scannedAt) < Date.parse(after.scannedAt) ? null : "not_earlier";
}

const codesOf = (r: SignedReportPayload) => [...new Set([...r.dtcs.stored, ...r.dtcs.pending, ...r.dtcs.permanent])];

export function repairProof(before: SignedReportPayload, after: SignedReportPayload): RepairProof {
  const change = compareWithReport(before, {
    vin: { value: after.vinFromEcu, source: "obd" },
    dtcs: codesOf(after).map((code) => ({ code })),
    sinceCleared: { distanceKm: after.resetEvidence.distanceSinceClearedKm, warmups: after.resetEvidence.warmupsSinceCleared },
    odometer: after.odometer,
    finishedAt: after.scannedAt,
  });
  const driven = change.odometerChangeKm;
  // A code missing from a newer scan that didn't read every code has not gone away (issue #155).
  const unread = flaggedCodesUnread(after.redFlags);
  const goneCodes = unread ? [] : change.goneCodes;
  const sinceReset = after.resetEvidence.distanceSinceClearedKm;
  // Reset between the scans: a counter went down, or it covers less distance than was driven since.
  const resetBetween = change.clearedSince === true || (sinceReset !== null && driven !== null && sinceReset < driven);

  const monitors = MONITOR_NAMES.filter((name) => after.monitors[name] && after.monitors[name] !== "unsupported");
  const unfinished = monitors.filter((name) => after.monitors[name] === "incomplete");
  const nowComplete = monitors.filter((name) => before.monitors[name] === "incomplete" && after.monitors[name] === "complete");
  const recentReset = after.redFlags.some((f) => f.id === "RF-CLEARED-RECENT");
  const remaining = codesOf(after).filter((code) => !change.newCodes.includes(code));

  const proven =
    goneCodes.length > 0 &&
    codesOf(after).length === 0 &&
    after.scanComplete &&
    monitors.length > 0 &&
    unfinished.length === 0 &&
    !recentReset &&
    (driven === null || driven >= 0);

  const named = (codes: string[]) => codes.map((c) => `${c} (${plainForCode(c).title})`).join(", ");
  const tests = (names: typeof monitors) => names.map((n) => MONITOR_PLAIN[n].label).join(", ");
  const lines = [
    unread
      ? "The newer scan couldn't read every check, so it can't show that a code has gone away."
      : goneCodes.length
        ? `No longer reported: ${named(goneCodes)}.`
        : "No code from the earlier scan has gone away.",
    ...(remaining.length ? [`Still reported: ${named(remaining)}.`] : []),
    ...(change.newCodes.length ? [`New since the earlier scan: ${named(change.newCodes)}.`] : []),
    ...(monitors.length === 0 ? ["The newer scan reported no self-tests."] : []),
    ...(unfinished.length ? [`Self-tests not finished yet: ${tests(unfinished)}.`] : monitors.length ? ["Every self-test has finished."] : []),
    ...(nowComplete.length ? [`Finished since the earlier scan: ${tests(nowComplete)}.`] : []),
    ...(recentReset
      ? ["Codes were cleared or the battery was disconnected recently, so a fault may not show yet."]
      : resetBetween
        ? ["The fault memory was reset between the two scans (codes cleared or the battery disconnected)."]
        : []),
    ...(after.scanComplete ? [] : ["The newer scan is incomplete."]),
    ...(driven === null
      ? []
      : driven < 0
        ? [`The odometer reads ${distanceText(-driven, after.units)} less than in the earlier scan. Check the readings.`]
        : [`Driven ${distanceText(driven, after.units)} between the scans${change.odometerSource === "entered" ? " (from the entered readings)" : ""}.`]),
  ];

  return { beforeScannedAt: before.scannedAt, proven, demo: after.demo, goneCodes, newCodes: change.newCodes, lines };
}
