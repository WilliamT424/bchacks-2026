// Stores a scan on an appraisal: enrichment (VIN → vehicle → recalls), then the red-flag rules.
// Shared by PUT /api/appraisals/:id/scan and the demo routes.
import "server-only";
import { updateAppraisal, type Appraisal } from "@/lib/db/appraisals";
import { checkedRecalls, enrichScan } from "@/lib/enrich/enrich";
import type { EnrichOptions } from "@/lib/enrich/vpic";
import { checkRawLog } from "@/lib/report/rawLogCheck";
import type { ScanResult } from "@/lib/scan/types";
import { evaluateRedFlags, scanVerdict } from "./redflags";

export async function saveScan(appraisal: Appraisal, scan: ScanResult, opts: EnrichOptions = {}) {
  const enriched = await enrichScan(scan, appraisal.vehicle, opts);
  const { vehicle, notices } = enriched;
  const redFlags = evaluateRedFlags(scan, vehicle, enriched.recalls);
  const recalls = checkedRecalls(vehicle, enriched.recalls, notices);

  updateAppraisal(appraisal.id, {
    ...(scan.transport === "mock" ? { userOdometerKm: scan.odometer.userKm } : {}),
    scan,
    vehicle,
    recalls,
    recallsCheckedAt: enriched.recallsCheckedAt ?? null,
    redFlags,
    status: "scanned",
    scenarioId: scan.scenarioId ?? null,
    // A new scan makes everything computed from the old one stale.
    diagnosis: null,
    parts: null,
    selection: null,
    estimate: null,
    order: null,
    scanError: null,
  });
  const verdict = scanVerdict(scan, redFlags)!;
  // The values are re-derived from the adapter log the scan carries (issue #47). A mismatch is marked, not
  // rejected: the scan is kept so the dealer can see it, and the signed report says the check failed.
  const rawLogCheck = checkRawLog(scan);
  const allNotices = rawLogCheck.status === "mismatch" ? [...notices, rawLogCheck.message] : notices;
  return { redFlags, confidence: verdict.confidence, headline: verdict.headline, vehicle, recalls, notices: allNotices, rawLogCheck };
}
