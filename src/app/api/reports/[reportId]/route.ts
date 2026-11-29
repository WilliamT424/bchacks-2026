// GET /api/reports/:reportId → { payload, signature, kid } (public). Verify with GET /api/report-key, or
// let the server check it with GET /api/reports/:reportId/verify.
import { getSignedReport } from "@/lib/db/signedReports";
import { apiError, handler, json } from "../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) => {
  const report = getSignedReport(reportId);
  if (!report) throw apiError("report_not_found");
  return json({ payload: report.payload, signature: report.signature, kid: report.kid });
});
