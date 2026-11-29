// GET /api/appraisals/:id/suggestions → { suggestions: string[] } (dealer route, PIN gate). Starter question
// chips for the chat, built from rules (no AI call): 3 to 5 once the car is scanned, [] before a scan.
import { starterSuggestions } from "@/lib/ai/suggestions";
import { getAppraisal } from "@/lib/db/appraisals";
import { handler, json, notFound, requirePin } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  return json({ suggestions: starterSuggestions(appraisal) });
});
