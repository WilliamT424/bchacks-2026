// GET /api/appraisals/:id: the full appraisal (PLAN.md §18), plus the trade-in confidence and the
// headline computed from the stored scan and red flags (null before a scan).
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { checkBodyVin } from "@/lib/report/bodyVin";
import { handler, json, notFound, requirePin } from "../../_lib/http";
import { scanVerdict } from "../../_lib/redflags";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const verdict = scanVerdict(appraisal.scan, appraisal.redFlags);
  // Door-jamb VIN compared with the VIN from the car's computer (issue #42); null until one is entered.
  const ecuVin = appraisal.scan?.vin.source === "obd" ? appraisal.scan.vin.value : null;
  const bodyVinCheck = appraisal.bodyVin ? checkBodyVin(appraisal.bodyVin.value, ecuVin) : null;
  return json({ ...appraisal, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS, bodyVinCheck });
});
