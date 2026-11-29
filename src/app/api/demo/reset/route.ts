// POST /api/demo/reset { scenarioId? } → 200 { demo, notice, removed, id, status } (issue #40, PLAN.md §23.1).
// Clears the history for judging: removes every demo appraisal (scenarioId set) with its share links and
// signed reports, keeps real cars, then creates one fresh demo appraisal (default DEMO_DEFAULT_SCENARIO).
// Unlike the other demo routes it deletes data, so it needs the PIN. The screen must confirm first.
import { z } from "zod/v4";
import { config } from "@/lib/config";
import { deleteDemoAppraisals } from "@/lib/db/appraisals";
import { createDemoAppraisal, demoLabel, requireScenario, ScenarioIdSchema } from "../../_lib/demo";
import { handler, json, readJson, requirePin } from "../../_lib/http";

const ResetSchema = z.object({ scenarioId: ScenarioIdSchema.optional() });

export const POST = handler(async (req) => {
  requirePin(req);
  const body = await readJson(req, ResetSchema, { optional: true });
  // Check the scenario before deleting anything.
  const scenario = requireScenario(body.scenarioId ?? config.DEMO_DEFAULT_SCENARIO);
  const removed = deleteDemoAppraisals();
  const created = await createDemoAppraisal(scenario);
  return json({ ...demoLabel(), removed, ...created });
});
