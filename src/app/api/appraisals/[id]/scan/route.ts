// PUT /api/appraisals/:id/scan: store the phone's ScanResult, then run enrichment and red-flag rules
// (PLAN.md §18). The server's red flags are authoritative.
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { ScanResultSchema } from "@/lib/scan/types";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";
import { evaluateRedFlags } from "../../../_lib/redflags";

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const scan = await readJson(req, ScanResultSchema);

  const vehicle = appraisal.vehicle;
  const recalls = appraisal.recalls ?? [];
  const notices: string[] = [];
  const redFlags = evaluateRedFlags(scan, vehicle, recalls);

  updateAppraisal(id, {
    scan,
    vehicle,
    recalls,
    redFlags,
    status: "scanned",
    scenarioId: scan.scenarioId ?? null,
  });
  return json({ redFlags, vehicle, recalls, notices });
});
