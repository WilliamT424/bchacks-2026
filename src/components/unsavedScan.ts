// A finished scan is kept in this browser until the server has it (#35), so a failed upload doesn't mean
// scanning the car again. Never throws: storage can be full, blocked or missing, and the scan must go on.
import { ScanResultSchema, type ScanResult } from "@/lib/scan/types";

const key = (appraisalId: string) => `tradein.unsavedScan.${appraisalId}`;

export function keepScan(appraisalId: string, scan: ScanResult): void {
  try {
    window.localStorage.setItem(key(appraisalId), JSON.stringify(scan));
  } catch {
    // The scan is still in memory for TRY AGAIN.
  }
}

export function dropScan(appraisalId: string): void {
  try {
    window.localStorage.removeItem(key(appraisalId));
  } catch {
    // Nothing to clean up if storage can't be reached.
  }
}

/** The stored scan, or null when there is none or it can't be read. */
export function keptScan(appraisalId: string): ScanResult | null {
  try {
    const stored = window.localStorage.getItem(key(appraisalId));
    if (!stored) return null;
    const parsed = ScanResultSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
