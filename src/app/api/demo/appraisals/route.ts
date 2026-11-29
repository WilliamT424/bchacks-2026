// POST /api/demo/appraisals { scenarioId, customerFirstName?, baseValueCents? } → 201 { id, status, demo, notice }.
// Creates an appraisal and saves the scenario's scan in one call (enrichment from fixtures, server-side
// red flags), so the frontend can jump straight to the findings screen. For failed-scan there is no scan:
// the appraisal gets status scan_failed and the scenario's error. Public: demo mode is P0.
import { NewAppraisalSchema } from "@/lib/db/appraisals";
import { createDemoAppraisal, demoLabel, requireScenario, ScenarioIdSchema } from "../../_lib/demo";
import { handler, json, readJson } from "../../_lib/http";

const DemoAppraisalSchema = NewAppraisalSchema.pick({ customerFirstName: true, baseValueCents: true }).extend({ scenarioId: ScenarioIdSchema });

export const POST = handler(async (req) => {
  const body = await readJson(req, DemoAppraisalSchema);
  const scenario = requireScenario(body.scenarioId);
  const created = await createDemoAppraisal(scenario, { customerFirstName: body.customerFirstName, baseValueCents: body.baseValueCents });
  return json({ ...demoLabel(), ...created }, 201);
});
