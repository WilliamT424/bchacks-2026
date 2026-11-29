// Stores a scan on an appraisal: enrichment (VIN → vehicle → recalls), then the red-flag rules.
// Shared by PUT /api/appraisals/:id/scan and the demo routes.
import "server-only";
import { updateAppraisal, type Appraisal } from "@/lib/db/appraisals";
import { enrichScan } from "@/lib/enrich/enrich";
import type { EnrichOptions } from "@/lib/enrich/vpic";
import type { ScanResult } from "@/lib/scan/types";
import { evaluateRedFlags, scanVerdict } from "./redflags";

export async function saveScan(appraisal: Appraisal, scan: ScanResult, opts: EnrichOptions = {}) {
  const { vehicle, recalls, notices } = await enrichScan(scan, appraisal.vehicle, opts);
  const redFlags = evaluateRedFlags(scan, vehicle, recalls);

    updateAppraisal(appraisal.id, {
    ...(scan.transport === "mock" ? { userOdometerKm: scan.odometer.userKm } : {}),
    scan,
    vehicle,
    recalls,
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
  return { redFlags, confidence: verdict.confidence, headline: verdict.headline, vehicle, recalls, notices };
}
