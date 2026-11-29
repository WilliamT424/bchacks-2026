// GET /api/reports/:reportId/verify → { status, reason, message, report? } (public): the server-side check
// for the QR verify page. status is exactly one of verified | modified | not_found | unable_to_verify
// (src/lib/report/status.ts). Always 200: every status is an answer. `report` ({ payload, signature, kid })
// is included whenever the report exists; only show it as trustworthy when status is "verified".
import { getSignedReportRaw } from "@/lib/db/signedReports";
import { VERIFY_MESSAGES } from "@/lib/report/status";
import { verifySignedReport } from "@/lib/report/sign";
import { handler, json } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) => {
  const row = reportId.length <= 64 ? getSignedReportRaw(reportId) : null;
  if (!row) return json({ status: "not_found", reason: "not_found", message: VERIFY_MESSAGES.not_found });

  const result = verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid });
  return json({
    status: result.status,
    reason: result.reason,
    message: result.message,
    report: { payload: row.payload, signature: row.signature, kid: row.kid },
  });
});
