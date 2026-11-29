// POST /api/vin { vin } → VehicleInfo (vPIC, or a fixture in NET_MODE=mock). PLAN.md §12.1, §18.
import { z } from "zod/v4";
import { LookupUnavailableError } from "@/lib/enrich/http";
import { decodeVin, VIN_PATTERN } from "@/lib/enrich/vpic";
import { apiError, handler, json, readJson, requirePin } from "../_lib/http";

const VinBodySchema = z.object({
  vin: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(VIN_PATTERN, "VIN must be 17 characters (letters and digits, no I, O or Q)")),
});

export const POST = handler(async (req) => {
  requirePin(req);
  const { vin } = await readJson(req, VinBodySchema);
  try {
    const vehicle = await decodeVin(vin);
    if (!vehicle) throw apiError("vin_not_decoded");
    return json(vehicle);
  } catch (err) {
    if (err instanceof LookupUnavailableError) {
      throw apiError("lookup_unavailable");
    }
    throw err;
  }
});
