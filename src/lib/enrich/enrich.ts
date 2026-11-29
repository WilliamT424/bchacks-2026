// Server-side enrichment after a scan: VIN → vehicle, vehicle → recalls. Never throws; problems become
// user-facing notices (PLAN.md §6 error branches).
import "server-only";
import type { ScanResult } from "../scan/types";
import { LookupUnavailableError } from "./http";
import { getRecallLookup } from "./recalls";
import type { Recall, VehicleInfo } from "./types";
import { decodeVin, VIN_PATTERN, type EnrichOptions } from "./vpic";

// recallsCheckedAt is set only when a recall lookup answered.
export type Enrichment = { vehicle: VehicleInfo | null; recalls: Recall[]; recallsCheckedAt?: string; notices: string[] };

export const NOTICES = {
  vinMissing: "We couldn't read the VIN. Type it in, or enter the year, make and model.",
  vinNotDecoded: "We couldn't look up this VIN. Enter the year, make and model.",
  vinOffline: "Vehicle lookup is offline right now. Enter the year, make and model, or try again later.",
  recallsOffline: "Recall lookup is offline right now, so recalls aren't shown.",
} as const;

export async function lookupRecalls(
  vehicle: VehicleInfo,
  opts: EnrichOptions = {},
): Promise<{ recalls: Recall[]; recallsCheckedAt?: string; notices: string[] }> {
  try {
    const { recalls, checkedAt } = await getRecallLookup({ make: vehicle.make, model: vehicle.model, year: vehicle.year }, opts);
    return { recalls, recallsCheckedAt: checkedAt, notices: [] };
  } catch (err) {
    if (!(err instanceof LookupUnavailableError)) console.error(err);
    return { recalls: [], notices: [NOTICES.recallsOffline] };
  }
}

// What to store: null means "not checked" (no vehicle, or the lookup failed), so no screen can read an empty list as
// "no recalls".
export function checkedRecalls(vehicle: VehicleInfo | null, recalls: Recall[], notices: string[]): Recall[] | null {
  return vehicle && !notices.includes(NOTICES.recallsOffline) ? recalls : null;
}

// A vehicle the user typed in wins over the VIN decode.
export async function enrichScan(
  scan: ScanResult,
  existing: VehicleInfo | null,
  opts: EnrichOptions = {},
): Promise<Enrichment> {
  const notices: string[] = [];
  let vehicle: VehicleInfo | null = existing?.source === "manual" ? existing : null;

  if (!vehicle) {
    const vin = scan.vin.value?.trim().toUpperCase() ?? "";
    if (!VIN_PATTERN.test(vin)) {
      notices.push(NOTICES.vinMissing);
    } else {
      try {
        vehicle = await decodeVin(vin, opts);
        if (!vehicle) notices.push(NOTICES.vinNotDecoded);
      } catch (err) {
        if (!(err instanceof LookupUnavailableError)) console.error(err);
        vehicle = existing;
        notices.push(NOTICES.vinOffline);
      }
    }
  }

  if (!vehicle) return { vehicle: null, recalls: [], notices };
  const recalls = await lookupRecalls(vehicle, opts);
  return { vehicle, ...recalls, notices: [...notices, ...recalls.notices] };
}
