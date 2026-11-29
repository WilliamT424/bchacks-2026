// One car's signed scans in date order (issue #164): what each reported, and how its codes differ from the scans
// before it. It never says why, and a value that was not read is null, not zero or "none".
// Pure; the caller checks every signature and picks reports of one VIN.
import type { SignedReportPayload } from "./payload";

export type TimelineEntry = {
  reportId: string;
  scannedAt: string;
  units: "imperial" | "metric";
  scanComplete: boolean;
  // true when this is another signed report of the same scan as the entry before it.
  sameScan: boolean;
  odometer: { pidKm: number | null; userKm: number | null };
  // null when the scan was incomplete and reported no codes, so nothing can be said about them.
  codes: { stored: string[]; pending: string[]; permanent: string[] } | null;
  // null when the car reported no self-tests.
  selfTests: { complete: number; incomplete: number } | null;
  // Codes compared with earlier scans. null when there is no earlier scan with codes to compare with.
  changes: {
    // Not in any earlier scan.
    first: string[];
    // Also in the previous scan.
    stayed: string[];
    // In an earlier scan, but not in the previous one.
    again: string[];
    // In the previous scan, not in this one. Empty when this scan is incomplete: a missing code may be unread.
    missing: string[];
  } | null;
};

const codesOf = (r: SignedReportPayload) => [...new Set([...r.dtcs.stored, ...r.dtcs.pending, ...r.dtcs.permanent])].sort();

export function buildTimeline(reports: SignedReportPayload[]): TimelineEntry[] {
  const ordered = [...reports].sort((a, b) => Date.parse(a.scannedAt) - Date.parse(b.scannedAt) || Date.parse(a.issuedAt) - Date.parse(b.issuedAt));
  const seen = new Set<string>();
  let previous: Set<string> | null = null;
  let last: { scannedAt: string; changes: TimelineEntry["changes"] } | null = null;
  const entries: TimelineEntry[] = [];

  for (const r of ordered) {
    const found = codesOf(r);
    const known = r.scanComplete || found.length > 0;
    const states = Object.values(r.monitors).filter((state) => state !== "unsupported");
    const sameScan = last !== null && last.scannedAt === r.scannedAt;
    let changes: TimelineEntry["changes"] = null;
    if (last && sameScan) {
      changes = last.changes;
    } else if (known) {
      if (previous) {
        const before: Set<string> = previous;
        changes = {
          first: found.filter((c) => !seen.has(c)),
          stayed: found.filter((c) => before.has(c)),
          again: found.filter((c) => seen.has(c) && !before.has(c)),
          missing: r.scanComplete ? [...before].filter((c) => !found.includes(c)) : [],
        };
      }
      // An incomplete scan adds what it found, but does not drop codes it may not have read.
      previous = new Set(r.scanComplete ? found : [...(previous ?? []), ...found]);
      for (const code of found) seen.add(code);
    }
    last = { scannedAt: r.scannedAt, changes };

    entries.push({
      reportId: r.reportId,
      scannedAt: r.scannedAt,
      units: r.units,
      scanComplete: r.scanComplete,
      sameScan,
      // A typed odometer of 0 means none was entered.
      odometer: { pidKm: r.odometer.pidKm, userKm: r.odometer.userKm > 0 ? r.odometer.userKm : null },
      codes: known ? r.dtcs : null,
      selfTests: states.length
        ? { complete: states.filter((s) => s === "complete").length, incomplete: states.filter((s) => s === "incomplete").length }
        : null,
      changes,
    });
  }
  return entries;
}
