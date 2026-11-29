// PUT /api/appraisals/:id/scan: store the phone's ScanResult, then run enrichment and red-flag rules
// (PLAN.md §18). The server's red flags are authoritative.
import { getAppraisal } from "@/lib/db/appraisals";
import { ScanResultSchema } from "@/lib/scan/types";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";
import { saveScan } from "../../../_lib/scan";

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const scan = await readJson(req, ScanResultSchema);
  return json(await saveScan(appraisal, scan));
});
