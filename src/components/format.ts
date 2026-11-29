// Display and form formatting for client pages. Pure: no server config, so units and currency are passed in.
import { KM_PER_MILE } from "@/lib/rules/format";

export type DistanceUnit = "km" | "mi";

// The server stores whole kilometres whatever the dealer typed.
export const odometerToKm = (value: number, unit: DistanceUnit): number => Math.round(unit === "mi" ? value * KM_PER_MILE : value);
