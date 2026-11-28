// PUT /api/appraisals/:id/selection { selectedCauses, orderOverrides, laborRate?, includeReserve? }
// → { selection, estimate, order } (PLAN.md §18). Recomputes and stores both.
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { causeKey } from "@/lib/estimate/estimate";
import { SelectionSchema } from "@/lib/order/selection";
import { ApiError, handler, json, notFound, readJson, requirePin } from "../../../_lib/http";
import { recompute } from "../../../_lib/recompute";

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  if (!appraisal.diagnosis) throw new ApiError(409, "diagnosis_required", "Run the diagnosis before choosing repairs.");
  const selection = await readJson(req, SelectionSchema);

  const known = new Set(appraisal.diagnosis.diagnosis.findings.flatMap((f) => f.causes.map((c) => causeKey(f.code, c.id))));
  const unknown = selection.selectedCauses.filter((k) => !known.has(k));
  if (unknown.length) throw new ApiError(400, "unknown_cause", `Unknown cause: ${unknown.join(", ")}`);

  const computed = recompute(appraisal, selection)!;
  updateAppraisal(id, { selection, estimate: computed.estimate, order: computed.order, status: "estimated" });
  return json({ selection, ...computed });
});
