// POST /api/recalls { make, model, year } → { recalls, lookupUrl } (PLAN.md §12.2, §18).
// Recalls are per model/year, not per VIN, so they may already be fixed: show lookupUrl with them.
import { z } from "zod/v4";
import { LookupUnavailableError } from "@/lib/enrich/http";
import { getRecalls, RECALL_LOOKUP_URL } from "@/lib/enrich/recalls";
import { ApiError, handler, json, readJson, requirePin } from "../_lib/http";

const RecallBodySchema = z.object({
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(80),
  year: z.coerce.number().int().min(1981).max(2100),
});

export const POST = handler(async (req) => {
  requirePin(req);
  const query = await readJson(req, RecallBodySchema);
  try {
    return json({ recalls: await getRecalls(query), lookupUrl: RECALL_LOOKUP_URL });
  } catch (err) {
    if (err instanceof LookupUnavailableError) {
      throw new ApiError(503, "lookup_unavailable", "Recall lookup is offline right now.");
    }
    throw err;
  }
});
