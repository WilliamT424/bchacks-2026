// GET /api/reports/:reportId → { payload, signature, kid } (public). Verify with GET /api/report-key.
import { getSignedReport } from "@/lib/db/signedReports";
import { handler, json, notFound } from "../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) => {
  const report = getSignedReport(reportId);
  if (!report) throw notFound("Report");
  return json({ payload: report.payload, signature: report.signature, kid: report.kid });
});
