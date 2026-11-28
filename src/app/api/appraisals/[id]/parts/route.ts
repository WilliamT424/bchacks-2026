// POST /api/appraisals/:id/parts { needKeys? } → { parts: PartsResult[] } (PLAN.md §14, §18).
// Default needs: high/medium causes, first 2 per finding. Results merge into what's stored, by needKey.
import { z } from "zod/v4";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { findParts, mergePartsResults } from "@/lib/parts/resolver";
import { ApiError, handler, json, notFound, readJson, requirePin } from "../../../_lib/http";
import { currentSelection, recompute } from "../../../_lib/recompute";

const PartsBodySchema = z.object({ needKeys: z.array(z.string().min(1).max(200)).max(50).optional() });

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  if (!appraisal.diagnosis) throw new ApiError(409, "diagnosis_required", "Run the diagnosis before looking up parts.");
  const { needKeys } = await readJson(req, PartsBodySchema, { optional: true });

  const diagnosis = appraisal.diagnosis.diagnosis;
  const fresh = await findParts({
    vehicle: appraisal.vehicle,
    vin: appraisal.scan?.vin.value,
    region: appraisal.region,
    diagnosis,
    needKeys,
  });
  const parts = mergePartsResults(appraisal.parts ?? [], fresh, diagnosis);
  // New prices change the estimate and order, so keep the stored ones current.
  const computed = recompute({ ...appraisal, parts }, currentSelection(appraisal));
  updateAppraisal(id, { parts, estimate: computed?.estimate ?? null, order: computed?.order ?? null });
  return json({ parts });
});
