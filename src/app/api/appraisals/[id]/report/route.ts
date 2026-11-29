// POST /api/appraisals/:id/report { showOffer? } → { reportId, url, payload, signature, kid }:
// issues a tamper-evident signed scan report (docs/signed-report.md). Dealer route (APP_PIN gate).
// GET /api/appraisals/:id/report → { report: the same shape, or null }: the newest report that still matches.
import { z } from "zod/v4";
import { getAppraisal } from "@/lib/db/appraisals";
import { currentSignedReport, issueSignedReport, VERIFY_PAGE_PATH } from "@/lib/report/issue";
import { apiError, handler, json, notFound, orFail, publicOrigin, readJson, requirePin } from "../../../_lib/http";

const ReportBodySchema = z.object({ showOffer: z.boolean().default(false) });

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  // A stored report that no longer reads back is "not signed" here; signing again replaces it.
  const report = await orFail("report_generation_failed", () => currentSignedReport(appraisal));
  return json({ report: report && { ...report, url: `${publicOrigin(req)}${VERIFY_PAGE_PATH}/${report.reportId}` } });
});

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  if (!appraisal.scan) throw apiError("scan_required", "Scan the car before creating a signed report.");
  const { showOffer } = await readJson(req, ReportBodySchema, { optional: true });

  // A bad signing key or a payload that won't validate is a report failure, not a generic 500.
  const report = await orFail("report_generation_failed", () => issueSignedReport(appraisal, { showOffer }));
  return json({ ...report, url: `${publicOrigin(req)}${VERIFY_PAGE_PATH}/${report.reportId}` }, 201);
});
