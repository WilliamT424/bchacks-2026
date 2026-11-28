// POST /api/appraisals: create a draft. GET /api/appraisals: newest 50 as summaries (PLAN.md §18).
import { config } from "@/lib/config";
import { createAppraisal, listAppraisals, NewAppraisalSchema } from "@/lib/db/appraisals";
import { handler, json, readJson, requirePin } from "../_lib/http";

export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  requirePin(req);
  const body = await readJson(req, NewAppraisalSchema);
  const appraisal = createAppraisal(body, config.REGION);
  return json({ id: appraisal.id }, 201);
});

export const GET = handler(async (req) => {
  requirePin(req);
  return json({ appraisals: listAppraisals(50) });
});
