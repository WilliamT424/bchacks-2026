// GET /api/appraisals/:id: the full appraisal (PLAN.md §18), plus the trade-in confidence and the
// headline computed from the stored scan and red flags (null before a scan), and hints for finishing
// unfinished self-tests.
import { config } from "@/lib/config";
import { getAppraisal } from "@/lib/db/appraisals";
import { MONITOR_HINT_NOTE, MONITOR_HINT_SOURCES, monitorHintsForScan } from "@/lib/rules/monitorHints";
import { handler, json, notFound, requirePin } from "../../_lib/http";
import { scanVerdict } from "../../_lib/redflags";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const verdict = scanVerdict(appraisal.scan, appraisal.redFlags);
  // How to finish the unfinished self-tests (issue #49); null before a scan or when all are finished.
  const hints = appraisal.scan ? monitorHintsForScan(appraisal.scan) : [];
  const monitorHints = hints.length ? { hints, note: MONITOR_HINT_NOTE, sources: MONITOR_HINT_SOURCES } : null;
  return json({ ...appraisal, confidence: verdict?.confidence ?? null, headline: verdict?.headline ?? null, units: config.UNITS, monitorHints });
});
