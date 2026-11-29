// Server side of the red-flag rules engine (PLAN.md §11). The browser runs the same evaluate() for
// instant UI; this answer is the authoritative one that is stored and goes into signed reports.
import "server-only";
import { config } from "@/lib/config";
import type { Recall, VehicleInfo } from "@/lib/enrich/types";
import { confidenceForScan, type TradeInConfidence } from "@/lib/rules/confidence";
import { evaluate, scanHeadline, type Headline } from "@/lib/rules/redflags";
import type { RedFlag } from "@/lib/rules/types";
import type { ScanResult } from "@/lib/scan/types";

export function evaluateRedFlags(scan: ScanResult, vehicle: VehicleInfo | null, recalls: Recall[]): RedFlag[] {
  // No vehicle means no make/model/year, so no recall flag.
  return evaluate(scan, { recalls: vehicle ? recalls : null, units: config.UNITS, clearedKmThreshold: config.CLEARED_KM_THRESHOLD });
}

// Confidence and headline for a stored scan, or null before the car is scanned.
export function scanVerdict(scan: ScanResult | null, flags: RedFlag[] | null): { confidence: TradeInConfidence; headline: Headline } | null {
  if (!scan) return null;
  const list = flags ?? [];
  return { confidence: confidenceForScan(scan, list), headline: scanHeadline(scan, list, config.UNITS) };
}
