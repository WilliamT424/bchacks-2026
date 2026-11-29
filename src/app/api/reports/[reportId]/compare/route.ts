// POST /api/reports/:reportId/compare { scan } | { demo: true } → 200 { status, reason, message, comparison }
// (issue #43). Compares a handover re-scan with a stored signed report. Public like the verify page, and
// nothing is stored. Only a report whose signature checks out is compared; otherwise comparison is null.
// { demo: true } uses the hero car's handover demo scan, and only works for a demo report.
import { z } from "zod/v4";
import { getSignedReportRaw } from "@/lib/db/signedReports";
import { handoverDemoScanAt } from "@/lib/demo";
import { compareWithReport } from "@/lib/report/compare";
import { SignedReportPayloadSchema } from "@/lib/report/payload";
import { verifySignedReport } from "@/lib/report/sign";
import { VERIFY_MESSAGES } from "@/lib/report/status";
import { ScanResultSchema } from "@/lib/scan/types";
import { apiError, handler, json, readJson } from "../../../_lib/http";

const CompareSchema = z.union([z.object({ demo: z.literal(true) }), z.object({ scan: ScanResultSchema })]);

export const POST = handler<{ reportId: string }>(async (req, { reportId }) => {
  const body = await readJson(req, CompareSchema);
  const row = reportId.length <= 64 ? getSignedReportRaw(reportId) : null;
  if (!row) return json({ status: "not_found", reason: "not_found", message: VERIFY_MESSAGES.not_found, comparison: null });

  const result = verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid });
  const parsed = result.status === "verified" ? SignedReportPayloadSchema.safeParse(row.payload) : null;
  if (!parsed?.success) return json({ status: result.status, reason: result.reason, message: result.message, comparison: null });

  const report = parsed.data;
  if ("demo" in body && !report.demo) throw apiError("invalid_request", "The demo handover scan can only be compared with a demo report.");
  const scan = "demo" in body ? handoverDemoScanAt() : body.scan;
  return json({ status: result.status, reason: result.reason, message: result.message, comparison: compareWithReport(report, scan) });
});
