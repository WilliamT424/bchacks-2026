// GET /api/report/:token/explain → ReportExplanationResult (public, for the customer report /r/[token]).
// The same plain-English explanation as the verify page, built from the appraisal's scan through the
// signed-report payload builder, so it sees exactly the facts a report would carry (no name, VIN or offer).
import { explainReport, reportFacts } from "@/lib/ai/explainReport";
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { checkShareToken } from "@/lib/db/share";
import { buildSignedPayload } from "@/lib/report/payload";
import { apiError, handler, json } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ token: string }>(async (_req, { token }) => {
  const check = checkShareToken(token);
  if (!check.ok) throw check.reason === "not_found" ? apiError("not_found", "This report link doesn't exist.") : apiError(check.reason);
  const appraisal = getAppraisal(check.share.appraisalId);
  if (!appraisal) throw apiError("not_found", "This report link doesn't exist.");
  if (!appraisal.scan) throw apiError("scan_required", "This car hasn't been scanned yet.");
  const payload = buildSignedPayload(appraisal, {
    reportId: "customer-report",
    issuedAt: new Date().toISOString(),
    appVersion: "",
    units: config.UNITS,
    showOffer: false,
  });
  return json(await explainReport(reportFacts(payload, appraisal.region)));
});
