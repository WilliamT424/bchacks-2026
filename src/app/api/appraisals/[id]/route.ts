// GET /api/appraisals/:id: the full appraisal (PLAN.md §18).
import { getAppraisal } from "@/lib/db/appraisals";
import { handler, json, notFound, requirePin } from "../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  return json(appraisal);
});
