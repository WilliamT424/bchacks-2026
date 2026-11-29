// GET /api/report/:token → customer report data (public: no PIN). The /r/[token] page can call
// buildReportData() directly instead. Expired or revoked links answer 410.
import { buildReportData } from "@/lib/db/report";
import { apiError, handler, json } from "../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ token: string }>(async (_req, { token }) => {
  const result = buildReportData(token);
  if (!result.ok) throw result.reason === "not_found" ? apiError("not_found", "This report link doesn't exist.") : apiError(result.reason);
  return json(result.report);
});
