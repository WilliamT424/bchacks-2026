// GET /api/appraisals/:id/order.csv: the parts order as a CSV download (PLAN.md §18).
// Behind the PIN gate; a plain link works because the gate also accepts the app_pin cookie.
import { getAppraisal } from "@/lib/db/appraisals";
import { orderToCsv } from "@/lib/order/csv";
import { ApiError, handler, notFound, requirePin } from "../../../_lib/http";
import { currentSelection, recompute } from "../../../_lib/recompute";

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const order = appraisal.order ?? recompute(appraisal, currentSelection(appraisal))?.order;
  if (!order) throw new ApiError(409, "diagnosis_required", "Run the diagnosis before exporting a parts order.");

  const name = (appraisal.scan?.vin.value ?? appraisal.id).replace(/[^A-Za-z0-9-]/g, "");
  return new Response(orderToCsv(order), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="parts-order-${name}.csv"`,
      "cache-control": "no-store",
    },
  });
});
