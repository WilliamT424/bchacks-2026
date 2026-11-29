// POST /api/demo/appraisals { scenarioId, customerFirstName?, baseValueCents? } → 201 { id, status, demo }.
// Creates an appraisal and saves the scenario's scan in one call (enrichment from fixtures, server-side
// red flags), so the frontend can jump straight to the findings screen. Public: demo mode is P0.
import { config } from "@/lib/config";
import { createAppraisal, NewAppraisalSchema } from "@/lib/db/appraisals";
import { demoScanAt } from "@/lib/demo";
import { DEMO_ENRICH, demoLabel, requireScenario, ScenarioIdSchema } from "../../_lib/demo";
import { handler, json, readJson } from "../../_lib/http";
import { saveScan } from "../../_lib/scan";

const DemoAppraisalSchema = NewAppraisalSchema.pick({ customerFirstName: true, baseValueCents: true }).extend({ scenarioId: ScenarioIdSchema });

export const POST = handler(async (req) => {
  const body = await readJson(req, DemoAppraisalSchema);
  const scenario = requireScenario(body.scenarioId);
  const appraisal = createAppraisal(
    { userOdometerKm: scenario.userOdometerKm, customerFirstName: body.customerFirstName, baseValueCents: body.baseValueCents },
    config.REGION,
  );
  const scan = demoScanAt(scenario);
  if (!scan) return json({ ...demoLabel(), id: appraisal.id, status: appraisal.status }, 201);
  await saveScan(appraisal, scan, DEMO_ENRICH);
  return json({ ...demoLabel(), id: appraisal.id, status: "scanned" }, 201);
});
