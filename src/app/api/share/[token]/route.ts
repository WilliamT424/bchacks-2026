// DELETE /api/share/:token → 204: revokes a customer report link (PLAN.md §18).
import { revokeShareToken } from "@/lib/db/share";
import { handler, notFound, requirePin } from "../../_lib/http";

export const DELETE = handler<{ token: string }>(async (req, { token }) => {
  requirePin(req);
  if (!revokeShareToken(token)) throw notFound("Share link");
  return new Response(null, { status: 204 });
});
