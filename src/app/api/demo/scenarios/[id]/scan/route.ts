// GET /api/demo/scenarios/:id/scan → { demo, notice, scenarioId, scan, failure }. Public demo data.
// `scan` is the scenario's ScanResult, stamped as finishing now (PUT it to /api/appraisals/:id/scan as is);
// for failed-scan, `scan` is null and `failure` is the { step, error } the browser would report.
import { demoScanAt } from "@/lib/demo";
import { demoLabel, requireScenario } from "../../../../_lib/demo";
import { handler, json } from "../../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (_req, { id }) => {
  const scenario = requireScenario(id);
  return json({ ...demoLabel(), scenarioId: scenario.id, scan: demoScanAt(scenario), failure: scenario.failure });
});
