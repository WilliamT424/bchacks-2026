// GET /api/config → { units, currency, region }. Public, non-secret display settings (UNITS, CURRENCY,
// REGION) so screens show km or miles and the right currency without hardcoding either.
import { config } from "@/lib/config";
import { handler, json } from "../_lib/http";

export const GET = handler(async () => json({ units: config.UNITS, currency: config.CURRENCY, region: config.REGION }));
