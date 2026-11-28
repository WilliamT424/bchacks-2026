// POST /api/pin { pin }: checks the optional APP_PIN and sets it as a cookie, so plain links
// (like the CSV download) pass the gate. GET /api/pin says whether a PIN is required.
import { z } from "zod/v4";
import { ApiError, handler, json, PIN_COOKIE, pinEnabled, pinMatches, readJson } from "../_lib/http";

export const dynamic = "force-dynamic";

const PinSchema = z.object({ pin: z.string().min(1).max(64) });

export const GET = handler(async () => json({ required: pinEnabled() }));

export const POST = handler(async (req) => {
  const { pin } = await readJson(req, PinSchema);
  if (!pinEnabled()) return new Response(null, { status: 204 });
  if (!pinMatches(pin)) throw new ApiError(401, "pin_invalid", "That PIN is not right.");
  const cookie = `${PIN_COOKIE}=${encodeURIComponent(pin)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 12}`;
  return new Response(null, { status: 204, headers: { "set-cookie": cookie } });
});
