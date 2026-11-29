// GET /api/report/:token → customer report data (public: no PIN). The /r/[token] page can call
// buildReportData() directly instead. Expired or revoked links answer 410. `?lang=fr` gives the French text (issue #53).
import { buildReportData } from "@/lib/db/report";
import { apiError, handler, json } from "../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ token: string }>(async (req, { token }) => {
  const lang = new URL(req.url).searchParams.get("lang") === "fr" ? "fr" : "en";
  const result = buildReportData(token, undefined, undefined, lang);
  if (!result.ok) throw result.reason === "not_found" ? apiError("not_found", "This report link doesn't exist.") : apiError(result.reason);
  return json(result.report);
});
