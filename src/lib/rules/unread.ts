// A scan can finish although its warning light and trouble codes weren't all read (issue #155). Such a car must
// never read as clean. Pure and isomorphic.
import type { ScanResult } from "../scan/types";

/** True when a finished scan has an error in the "mil" step. An unfinished scan is RF-SCAN-INCOMPLETE instead. */
export function codesUnread(scan: Pick<ScanResult, "complete" | "errors">): boolean {
  return scan.complete && scan.errors.some((e) => e.step === "mil");
}

/** The same fact, read back from stored or signed red flags (signed reports don't carry scan errors). */
export function flaggedCodesUnread(flags: ReadonlyArray<{ id: string }>): boolean {
  return flags.some((f) => f.id === "RF-CODES-UNREAD");
}
