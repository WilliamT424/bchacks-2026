// POST /api/reports/verify { payload, signature, kid } → { valid, reason, message? } (public).
// Server-side check, e.g. for a report file a buyer uploads. Always 200: a bad report is an answer.
import { z } from "zod/v4";
import { verifySignedReport } from "@/lib/report/sign";
import { handler, json, readJson } from "../../_lib/http";

const VerifyBodySchema = z.object({
  payload: z.record(z.string(), z.unknown()),
  signature: z.string().max(200),
  kid: z.string().max(64),
});

export const POST = handler(async (req) => {
  const body = await readJson(req, VerifyBodySchema);
  return json(verifySignedReport(body));
});
