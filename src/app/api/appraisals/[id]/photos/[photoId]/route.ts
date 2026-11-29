// DELETE /api/appraisals/:id/photos/:photoId → 204 (issue #46). A signed report that already lists the photo
// keeps its hash, and the verify page then shows that photo as missing.
import { deletePhoto } from "@/lib/db/photos";
import { handler, notFound, requirePin } from "../../../../_lib/http";

export const DELETE = handler<{ id: string; photoId: string }>(async (req, { id, photoId }) => {
  requirePin(req);
  if (!deletePhoto(id, photoId)) throw notFound("Photo");
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
});
