// PUT /api/appraisals/:id/vehicle: the vehicle typed in by hand when the VIN can't be read or decoded
// (PLAN.md §12.1). Refreshes recalls and, if a scan exists, red flags.
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { checkedRecalls, lookupRecalls } from "@/lib/enrich/enrich";
import { VehicleInfoSchema } from "@/lib/enrich/types";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";
import { evaluateRedFlags } from "../../../_lib/redflags";

const ManualVehicleSchema = VehicleInfoSchema.omit({ source: true });

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const vehicle = { ...(await readJson(req, ManualVehicleSchema)), source: "manual" as const };

  const found = await lookupRecalls(vehicle);
  const { notices } = found;
  const redFlags = appraisal.scan ? evaluateRedFlags(appraisal.scan, vehicle, found.recalls) : appraisal.redFlags;
  const recalls = checkedRecalls(vehicle, found.recalls, notices);
  // Likely causes, parts and prices depend on the vehicle, so anything computed for the old one is stale.
  const recallsCheckedAt = found.recallsCheckedAt ?? null;
  updateAppraisal(id, { vehicle, recalls, recallsCheckedAt, redFlags, diagnosis: null, parts: null, selection: null, estimate: null, order: null });
  return json({ vehicle, recalls, redFlags: redFlags ?? [], notices });
});
