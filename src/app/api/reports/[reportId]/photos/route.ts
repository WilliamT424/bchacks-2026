// GET /api/reports/:reportId/photos → 200 { status, photos } (issue #46). For the verify page: every photo the
// signed report lists, checked against the hash it was signed with. Public, always 200.
// Each photo is "match" (unchanged), "changed" (the stored bytes no longer match the signed hash) or "missing".
// Photos are only checked for a report whose own signature verifies; otherwise photos is [].
import { getPhoto, sha256Hex } from "@/lib/db/photos";
import { getSignedReportRaw } from "@/lib/db/signedReports";
import { SignedReportPayloadSchema } from "@/lib/report/payload";
import { verifySignedReport } from "@/lib/report/sign";
import { handler, json, orFail } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (_req, { reportId }) =>
  orFail("report_verification_failed", () => {
    const row = reportId.length <= 64 ? getSignedReportRaw(reportId) : null;
    if (!row) return json({ status: "not_found", photos: [] });
    const result = verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid });
    const parsed = result.status === "verified" ? SignedReportPayloadSchema.safeParse(row.payload) : null;
    if (!parsed?.success) return json({ status: result.status, photos: [] });

    const photos = (parsed.data.photos ?? []).map((signed) => {
      const stored = getPhoto(signed.id);
      const status = !stored ? "missing" : sha256Hex(stored.data) === signed.sha256 ? "match" : "changed";
      return { ...signed, status, url: stored ? `/api/photos/${signed.id}` : null };
    });
    return json({ status: result.status, photos });
  }),
);
