// POST /api/appraisals/:id/drive/narrate → DriveNarrationResult (dealer route, PIN gate). Body: the test
// drive's summary and findings from src/lib/drive, as the phone computed them. The AI explains them in plain
// English, one point per finding; it never adds findings. Mock mode and any AI problem give a standard
// summary from the findings' own text. Nothing is stored.
import { narrateDrive, DriveNarrationInputSchema } from "@/lib/ai/narrateDrive";
import { vehicleForAi } from "@/lib/ai/request";
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { handler, json, notFound, readJson, requirePin } from "../../../../_lib/http";

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const body = await readJson(req, DriveNarrationInputSchema);
  return json(
    await narrateDrive({
      vehicle: vehicleForAi(appraisal),
      units: config.UNITS,
      region: appraisal.region,
      drive: body.summary,
      findings: body.findings,
    }),
  );
});
