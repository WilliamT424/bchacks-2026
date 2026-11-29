// POST /api/appraisals/:id/photos { image: base64, mediaType, label? } → 201 photo (issue #46).
// GET  /api/appraisals/:id/photos → { photos, reminder }.
// Condition photos stored with their SHA-256. A signed report issued afterwards lists every photo's hash.
import { z } from "zod/v4";
import { getAppraisal } from "@/lib/db/appraisals";
import { listPhotos, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_APPRAISAL, PHOTO_MEDIA_TYPES, PHOTO_REMINDER, savePhoto, type PhotoMeta } from "@/lib/db/photos";
import { apiError, handler, json, notFound, readJson, requirePin } from "../../../_lib/http";

const PhotoSchema = z.object({
  image: z
    .string()
    .min(100)
    .max(Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 4, "The photo is too large. Take it again at a lower resolution.")
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "image must be base64 without a data: prefix"),
  mediaType: z.enum(PHOTO_MEDIA_TYPES),
  label: z.string().trim().max(60).optional(),
});

const photoView = (p: PhotoMeta) => ({
  id: p.id,
  createdAt: p.createdAt,
  mediaType: p.mediaType,
  label: p.label,
  sha256: p.sha256,
  bytes: p.bytes,
  url: `/api/photos/${p.id}`,
});

export const POST = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!getAppraisal(id)) throw notFound();
  const body = await readJson(req, PhotoSchema);
  if (listPhotos(id).length >= MAX_PHOTOS_PER_APPRAISAL) {
    throw apiError("invalid_request", `An appraisal can have up to ${MAX_PHOTOS_PER_APPRAISAL} photos. Delete one first.`);
  }
  const data = Buffer.from(body.image, "base64");
  if (data.length > MAX_PHOTO_BYTES) throw apiError("invalid_request", "The photo is too large. Take it again at a lower resolution.");
  const photo = savePhoto(id, { data, mediaType: body.mediaType, label: body.label });
  return json({ ...photoView(photo), reminder: PHOTO_REMINDER }, 201);
});

export const GET = handler<{ id: string }>(async (req, { id }) => {
  requirePin(req);
  if (!getAppraisal(id)) throw notFound();
  return json({ photos: listPhotos(id).map(photoView), reminder: PHOTO_REMINDER });
});
