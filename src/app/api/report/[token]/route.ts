// GET /api/report/:token → customer report data (public: no PIN). The /r/[token] page can call
// buildReportData() directly instead. Expired or revoked links answer 410.
import { buildReportData } from "@/lib/db/report";
import { ApiError, handler, json } from "../../_lib/http";

export const dynamic = "force-dynamic";

const MESSAGES = {
  not_found: "This report link doesn't exist.",
  expired: "This report link has expired. Ask the dealer for a new one.",
  revoked: "This report link was turned off by the dealer.",
} as const;

export const GET = handler<{ token: string }>(async (_req, { token }) => {
  const result = buildReportData(token);
  if (!result.ok) throw new ApiError(result.reason === "not_found" ? 404 : 410, result.reason, MESSAGES[result.reason]);
  return json(result.report);
});
