// POST /api/reports/verify { payload, signature, kid } → { valid, status, reason, message, action } (public).
// Server-side check, e.g. for a report file a buyer uploads. Always 200: a bad report is an answer.
// status is verified | modified | unable_to_verify (src/lib/report/status.ts), as for verify by id.
import { z } from "zod/v4";
import { verifySignedReport } from "@/lib/report/sign";
import { actionForStatus } from "@/lib/report/status";
import { handler, json, orFail, readJson } from "../../_lib/http";

const VerifyBodySchema = z.object({
  payload: z.record(z.string(), z.unknown()),
  signature: z.string().max(200),
  kid: z.string().max(64),
});

export const POST = handler(async (req) => {
  const body = await readJson(req, VerifyBodySchema);
  const result = await orFail("report_verification_failed", () => verifySignedReport(body));
  return json({ ...result, action: actionForStatus(result.status) });
});
