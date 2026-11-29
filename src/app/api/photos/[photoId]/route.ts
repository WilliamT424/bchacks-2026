// GET /api/photos/:photoId → the stored image bytes (issue #46). Public like the verify page: the id is a
// 128-bit random token that only appears in the appraisal and in signed reports.
import { getPhoto } from "@/lib/db/photos";
import { handler, notFound } from "../../_lib/http";

export const GET = handler<{ photoId: string }>(async (_req, { photoId }) => {
  const photo = photoId.length <= 64 ? getPhoto(photoId) : null;
  if (!photo) throw notFound("Photo");
  return new Response(new Uint8Array(photo.data), {
    status: 200,
    headers: {
      "content-type": photo.mediaType,
      "content-length": String(photo.bytes),
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
});
