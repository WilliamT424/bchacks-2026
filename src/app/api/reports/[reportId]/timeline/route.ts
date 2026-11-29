// GET /api/reports/:reportId/timeline → 200 { timeline, message } (public, issue #164): every signed scan of the
// same car, oldest first. Only built from a report whose signature checks out and that has a VIN read from the
// car; otherwise timeline is null and message says why.
import { verifiedPayload } from "@/lib/report/repairData";
import { timelineFor } from "@/lib/report/timelineData";
import { handler, json, orFail } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) =>
  orFail("report_verification_failed", () => {
    const anchor = verifiedPayload(reportId);
    if (!anchor) return json({ timeline: null, message: "No scan history: this report is missing or did not pass the check." });
    const timeline = timelineFor(anchor);
    return json({ timeline, message: timeline ? null : "No scan history: this report has no VIN read from the car, so it can't be matched to other scans." });
  }),
);
