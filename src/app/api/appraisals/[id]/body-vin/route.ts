// PUT /api/appraisals/:id/body-vin { vin, source: "barcode" | "typed" } → { bodyVin, check } (issue #42).
// Saves the VIN from the door-jamb label and compares it with the VIN the car's computer reported.
// DELETE removes it (a mis-read barcode). Reports already signed keep what they were signed with.
import { z } from "zod/v4";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { checkBodyVin, isValidBodyVin, normalizeBodyVin } from "@/lib/report/bodyVin";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";

const BodyVinBodySchema = z.object({
  vin: z.string().max(40).refine(isValidBodyVin, "VIN must be 17 characters (letters and digits, no I, O or Q)"),
  source: z.enum(["barcode", "typed"]),
});

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const body = await readJson(req, BodyVinBodySchema);

  const bodyVin = { value: normalizeBodyVin(body.vin), source: body.source, at: new Date().toISOString() };
  updateAppraisal(id, { bodyVin });
  const ecuVin = appraisal.scan?.vin.source === "obd" ? appraisal.scan.vin.value : null;
  return json({ bodyVin, check: checkBodyVin(bodyVin.value, ecuVin) });
});

export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!getAppraisal(id)) throw notFound();
  updateAppraisal(id, { bodyVin: null });
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
});
