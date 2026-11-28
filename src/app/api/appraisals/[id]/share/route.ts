// POST /api/appraisals/:id/share { showOffer } → { url, token, expiresAt } (PLAN.md §18).
import { z } from "zod/v4";
import { config } from "@/lib/config";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { createShareToken } from "@/lib/db/share";
import { handler, json, notFound, readJson, requirePin } from "../../../_lib/http";

const ShareBodySchema = z.object({ showOffer: z.boolean().default(false) });

// The public origin as the phone saw it (works behind a tunnel or proxy).
function publicOrigin(req: Request): string {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const { showOffer } = await readJson(req, ShareBodySchema, { optional: true });

  const share = createShareToken(id, { showOffer, ttlDays: config.SHARE_TTL_DAYS });
  updateAppraisal(id, { status: "shared" });
  return json({ url: `${publicOrigin(req)}/r/${share.token}`, token: share.token, expiresAt: share.expiresAt }, 201);
});
