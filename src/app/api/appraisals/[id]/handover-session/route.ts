// POST /api/appraisals/:id/handover-session → { sessionId, url }: starts the live handover check for the
// newest signed report, or returns the one already running (issue #162). DELETE ends it. Dealer route (APP_PIN gate).
import { getAppraisal } from "@/lib/db/appraisals";
import { endHandoverSessions, startHandoverSession } from "@/lib/report/handoverSession";
import { currentSignedReport } from "@/lib/report/issue";
import { apiError, handler, json, notFound, orFail, publicOrigin, requirePin } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const report = await orFail("report_generation_failed", () => currentSignedReport(appraisal));
  if (!report) throw apiError("signed_report_required");
  const session = startHandoverSession(id, report.reportId);
  return json({ sessionId: session.id, url: `${publicOrigin(req)}/handover/${session.id}` }, 201);
});

export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!getAppraisal(id)) throw notFound();
  endHandoverSessions(id);
  return new Response(null, { status: 204 });
});
