// GET /api/appraisals/:id/earlier-reports → { reports: [{ reportId, scannedAt, codeCount }] } (issue #115): earlier
// signed reports of the same car as this appraisal's current signed report. Dealer route (APP_PIN gate).
import { getAppraisal } from "@/lib/db/appraisals";
import { currentSignedReport } from "@/lib/report/issue";
import { earlierReports } from "@/lib/report/repairData";
import { handler, json, notFound, orFail, requirePin } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const reports = await orFail("report_verification_failed", () => {
    const current = currentSignedReport(appraisal);
    return current ? earlierReports(current.payload) : [];
  });
  return json({ reports });
});
