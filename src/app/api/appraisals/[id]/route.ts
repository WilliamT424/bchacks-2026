// GET /api/appraisals/:id: the full appraisal (PLAN.md §18), plus the trade-in confidence and the
// headline computed from the stored scan and red flags (null before a scan).
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { checkRawLog } from "@/lib/report/rawLogCheck";
import { handler, json, notFound, requirePin } from "../../_lib/http";
import { scanVerdict } from "../../_lib/redflags";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const verdict = scanVerdict(appraisal.scan, appraisal.redFlags);
  return json({ ...appraisal, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS, rawLogCheck: appraisal.scan ? checkRawLog(appraisal.scan) : null });
});
