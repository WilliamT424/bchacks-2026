// Seam for the red-flag rules engine (PLAN.md §11). The engine (src/lib/rules/redflags.ts, bot task
// 0000-140) doesn't exist yet, so the server stores scans without flags. When it lands, call its
// evaluate() here; nothing else in the API needs to change.
import "server-only";
import type { RedFlag } from "@/lib/db/schemas";
import type { Recall, VehicleInfo } from "@/lib/enrich/types";
import type { ScanResult } from "@/lib/scan/types";

export function evaluateRedFlags(scan: ScanResult, vehicle: VehicleInfo | null, recalls: Recall[]): RedFlag[] {
  void scan;
  void vehicle;
  void recalls;
  return [];
}
