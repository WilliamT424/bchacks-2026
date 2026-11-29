// GET /api/reports/:reportId/explain → ReportExplanationResult (public, for the buyer's verify page).
// Explains the signed report's contents in plain English (docs/ai-skill.md). The explanation is not part of
// the signed report: show `label` with it. Mock mode and any AI problem give a standard explanation.
// Live answers are cached by the report's facts, so each distinct report costs at most one AI call.
import { explainReport, reportFacts } from "@/lib/ai/explainReport";
import { getSignedReport } from "@/lib/db/signedReports";
import { apiError, handler, json } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) => {
  const report = getSignedReport(reportId);
  if (!report) throw apiError("report_not_found");
  return json(await explainReport(reportFacts(report.payload)));
});
