// GET /api/appraisals/:id: the full appraisal (PLAN.md §18), plus the trade-in confidence and the
// headline computed from the stored scan and red flags (null before a scan), and hints for finishing
// unfinished self-tests.
// PATCH /api/appraisals/:id { userOdometerKm?, customerFirstName?, baseValueCents? } → the updated appraisal (issue #25).
// DELETE /api/appraisals/:id → 204; share links and signed reports for it stop working.
import { config } from "@/lib/config";
import { AppraisalEditSchema, deleteAppraisal, getAppraisal, updateAppraisal, type AppraisalPatch } from "@/lib/db/appraisals";
import { MONITOR_HINT_NOTE, MONITOR_HINT_SOURCES, monitorHintsForScan } from "@/lib/rules/monitorHints";
import { checkBodyVin } from "@/lib/report/bodyVin";
import { checkRawLog } from "@/lib/report/rawLogCheck";
import { handler, json, notFound, readJson, requirePin } from "../../_lib/http";
import { currentSelection, recompute } from "../../_lib/recompute";
import { evaluateRedFlags, scanVerdict } from "../../_lib/redflags";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const verdict = scanVerdict(appraisal.scan, appraisal.redFlags);
  // How to finish the unfinished self-tests (issue #49); null before a scan or when all are finished.
  const hints = appraisal.scan ? monitorHintsForScan(appraisal.scan) : [];
  const monitorHints = hints.length ? { hints, note: MONITOR_HINT_NOTE, sources: MONITOR_HINT_SOURCES } : null;
  // Door-jamb VIN compared with the VIN from the car's computer (issue #42); null until one is entered.
  const ecuVin = appraisal.scan?.vin.source === "obd" ? appraisal.scan.vin.value : null;
  const bodyVinCheck = appraisal.bodyVin ? checkBodyVin(appraisal.bodyVin.value, ecuVin) : null;
  const rawLogCheck = appraisal.scan ? checkRawLog(appraisal.scan) : null;
  return json({ ...appraisal, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS, monitorHints, bodyVinCheck, rawLogCheck });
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
