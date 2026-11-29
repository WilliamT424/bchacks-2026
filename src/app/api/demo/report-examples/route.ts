// POST /api/demo/report-examples { scenarioId? } → { demo, notice, scenarioId, valid, tampered, change }.
// Two signed copies of a demo report, signed with the server's current key: `valid` verifies, and
// `tampered` is the same report with one field edited (`change` says which), so it fails. Lets the
// "an edited copy fails" moment run on any machine. Public; nothing is stored.
import { z } from "zod/v4";
import packageJson from "../../../../../package.json";
import { config } from "@/lib/config";
import { newShareToken } from "@/lib/db/ids";
import { buildSignedPayload, type SignedReportPayload } from "@/lib/report/payload";
import { signPayload } from "@/lib/report/sign";
import { demoAppraisal, demoLabel, requireScenario, ScenarioIdSchema } from "../../_lib/demo";
import { handler, json, readJson } from "../../_lib/http";

const BodySchema = z.object({ scenarioId: ScenarioIdSchema.optional() });

// How far the edited copy rolls the odometer back.
const ROLLBACK_KM = 40000;

export const POST = handler(async (req) => {
  const { scenarioId } = await readJson(req, BodySchema, { optional: true });
  const scenario = requireScenario(scenarioId ?? config.DEMO_DEFAULT_SCENARIO);
  const now = new Date();
  const appraisal = await demoAppraisal(scenario, now);

  const payload = buildSignedPayload(appraisal, {
    reportId: `demo-${newShareToken()}`,
    issuedAt: now.toISOString(),
    appVersion: packageJson.version,
    units: config.UNITS,
    showOffer: false,
  });
  const { signature, kid } = signPayload(payload);

  // Same signature, one edited field: a lower odometer reading.
  const edited: SignedReportPayload = structuredClone(payload);
  const from = payload.odometer.userKm;
  const to = Math.max(0, from - ROLLBACK_KM);
  edited.odometer.userKm = to;

  return json({
    ...demoLabel(),
    scenarioId: scenario.id,
    valid: { payload, signature, kid },
    tampered: { payload: edited, signature, kid },
    change: { field: "odometer.userKm", from, to },
  });
});
