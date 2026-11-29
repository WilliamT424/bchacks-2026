// GET /api/appraisals/:id/earlier-reports → { reports: [{ reportId, scannedAt, codeCount }], handover }
// `reports` (issue #115): earlier signed reports of the same car as this appraisal's current signed report.
// `handover` (issue #43): { reportId, scannedAt } of a report this appraisal signed before it was scanned
// again, or null. Dealer route (APP_PIN gate).
import { getAppraisal } from "@/lib/db/appraisals";
import { currentSignedReport } from "@/lib/report/issue";
import { earlierReports, reportBeforeScan } from "@/lib/report/repairData";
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
  const handover = await orFail("report_verification_failed", () =>
    appraisal.scan ? reportBeforeScan(id, appraisal.scan.finishedAt) : null,
  );
  return json({ reports, handover });
});
