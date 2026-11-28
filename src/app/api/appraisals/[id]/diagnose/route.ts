// POST /api/appraisals/:id/diagnose → DiagnosisResult (PLAN.md §13, §18). Mock or live per AI_MODE;
// live answers are cached. AI problems never fail the request: the result falls back to the KB.
import { diagnose } from "@/lib/ai/diagnose";
import { buildDiagnosisRequest } from "@/lib/ai/request";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { ApiError, handler, json, notFound, requirePin } from "../../../_lib/http";

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  if (!appraisal.scan) throw new ApiError(409, "scan_required", "Scan the car before asking for a diagnosis.");

  const result = await diagnose(buildDiagnosisRequest(appraisal), { scenarioId: appraisal.scenarioId });
  // Parts were found for the old causes, so they go too.
  updateAppraisal(id, { diagnosis: result, status: "diagnosed", parts: null });
  return json(result);
});
