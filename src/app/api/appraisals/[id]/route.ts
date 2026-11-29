// GET /api/appraisals/:id: the full appraisal (PLAN.md §18), plus the trade-in confidence and the
// headline computed from the stored scan and red flags (null before a scan).
// PATCH /api/appraisals/:id { userOdometerKm?, customerFirstName?, baseValueCents? } → the updated appraisal (issue #25).
// DELETE /api/appraisals/:id → 204; share links and signed reports for it stop working.
import { config } from "@/lib/config";
import { AppraisalEditSchema, deleteAppraisal, getAppraisal, updateAppraisal, type AppraisalPatch } from "@/lib/db/appraisals";
import { handler, json, notFound, readJson, requirePin } from "../../_lib/http";
import { currentSelection, recompute } from "../../_lib/recompute";
import { evaluateRedFlags, scanVerdict } from "../../_lib/redflags";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const verdict = scanVerdict(appraisal.scan, appraisal.redFlags);
  return json({ ...appraisal, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS });
});

export const PATCH = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const edit = await readJson(req, AppraisalEditSchema);

  const patch: AppraisalPatch = { ...edit };
  // The odometer-mismatch flag reads the scan's copy of the reading, so keep it in step and re-run the rules.
  if (edit.userOdometerKm !== undefined && appraisal.scan) {
    const scan = { ...appraisal.scan, odometer: { ...appraisal.scan.odometer, userKm: edit.userOdometerKm } };
    patch.scan = scan;
    patch.redFlags = evaluateRedFlags(scan, appraisal.vehicle, appraisal.recalls ?? []);
  }
  // The trade-in math starts from the base value, so refresh a saved estimate when it changes.
  if (edit.baseValueCents !== undefined && appraisal.diagnosis) {
    const computed = recompute({ ...appraisal, baseValueCents: edit.baseValueCents }, currentSelection(appraisal));
    if (computed) Object.assign(patch, { estimate: computed.estimate, order: computed.order });
  }

  const updated = updateAppraisal(id, patch)!;
  const verdict = scanVerdict(updated.scan, updated.redFlags);
  return json({ ...updated, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS });
});

export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!deleteAppraisal(id)) throw notFound();
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
});
