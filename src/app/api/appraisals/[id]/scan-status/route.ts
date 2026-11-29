// PUT /api/appraisals/:id/scan-status { status: "scanning" | "scan_failed" | "cancelled", error?: { code, message, step?, action? } }
// → { id, status, scanError }. The phone calls it when a Bluetooth scan starts and when one fails before
// there is a result, or when the user leaves mid-scan ("cancelled" puts the status back). "scanning" clears any stored error; "scan_failed" stores the error (or a generic one).
// A successful PUT /scan sets status "scanned" and clears the error. Existing scan data is kept either way.
import { z } from "zod/v4";
import { getAppraisal, ScanErrorSchema, updateAppraisal } from "@/lib/db/appraisals";
import { ERROR_CATALOG } from "@/lib/errors/catalog";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";

const ScanStatusSchema = z.object({
  status: z.enum(["scanning", "scan_failed", "cancelled"]),
  error: ScanErrorSchema.omit({ at: true }).optional(),
});

const GENERIC_FAILURE = { code: "scan_failed", message: ERROR_CATALOG.scan_failed.message, action: ERROR_CATALOG.scan_failed.action };

export const PUT = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const body = await readJson(req, ScanStatusSchema);

  const scanError = body.status === "scan_failed" ? { ...(body.error ?? GENERIC_FAILURE), at: new Date().toISOString() } : null;
  // A cancelled scan is not a failure: say again what the stored data already shows.
  const status =
    body.status !== "cancelled" ? body.status
    : !appraisal.scan ? "draft"
    : appraisal.selection ? "estimated"
    : appraisal.diagnosis ? "diagnosed"
    : "scanned";
  updateAppraisal(id, { status, scanError });
  return json({ id, status, scanError });
});
