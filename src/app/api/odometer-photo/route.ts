// POST /api/odometer-photo { image: base64, mediaType } → 200 { source, suggestion, notice, privacy } (issue #52).
// Reads the odometer from a dashboard photo. It only suggests a number: nothing is saved, and the screen
// must ask the user to confirm it before sending it with POST /api/appraisals or PATCH. AI problems never
// fail the request; they come back as suggestion: null with a notice to type the reading.
import { z } from "zod/v4";
import { ODOMETER_MEDIA_TYPES, ODOMETER_PHOTO_PRIVACY, readOdometerPhoto } from "@/lib/ai/odometer";
import { handler, json, readJson, requirePin } from "../_lib/http";

// About 5 MB of image (the API's limit for a base64 image), as base64 characters.
const MAX_BASE64_CHARS = 7_000_000;

const PhotoSchema = z.object({
  image: z
    .string()
    .min(100)
    .max(MAX_BASE64_CHARS, "The photo is too large. Take it again at a lower resolution.")
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "image must be base64 without a data: prefix"),
  mediaType: z.enum(ODOMETER_MEDIA_TYPES),
});

export const POST = handler(async (req) => {
  requirePin(req);
  const body = await readJson(req, PhotoSchema);
  const result = await readOdometerPhoto({ data: body.image, mediaType: body.mediaType });
  return json({ ...result, privacy: ODOMETER_PHOTO_PRIVACY });
});
