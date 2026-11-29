// POST /api/appraisals/:id/share { showOffer } → { url, token, expiresAt } (PLAN.md §18).
// GET /api/appraisals/:id/share → { share: { url, token, expiresAt, showOffer } | null }, the link still open.
import { z } from "zod/v4";
import { config } from "@/lib/config";
import { getAppraisal, updateAppraisal } from "@/lib/db/appraisals";
import { createShareToken, latestActiveShare } from "@/lib/db/share";
import { handler, json, notFound, publicOrigin, readJson, requirePin } from "../../../_lib/http";

const ShareBodySchema = z.object({ showOffer: z.boolean().default(false) });

export const dynamic = "force-dynamic";

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!getAppraisal(id)) throw notFound();
  const share = latestActiveShare(id);
  return json({
    share: share && {
      url: `${publicOrigin(req)}/r/${share.token}`,
      token: share.token,
      expiresAt: share.expiresAt,
      showOffer: share.showOffer === 1,
    },
  });
});

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  const { showOffer } = await readJson(req, ShareBodySchema, { optional: true });

  const share = createShareToken(id, { showOffer, ttlDays: config.SHARE_TTL_DAYS });
  updateAppraisal(id, { status: "shared" });
  return json({ url: `${publicOrigin(req)}/r/${share.token}`, token: share.token, expiresAt: share.expiresAt }, 201);
});
