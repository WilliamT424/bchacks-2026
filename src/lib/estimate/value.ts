// Rough vehicle value for the trade-in math when the owner doesn't enter one (issue #17).
// Pure and offline: a depreciation curve by vehicle class (from the decoded VIN) plus a mileage adjustment.
// It is a ballpark, not a market quote. Callers must label it "estimated" (PLAN.md §15).
import type { VehicleInfo } from "../enrich/types";

export type ValueEstimate = {
  // Whole currency units, same currency as `currency`.
  base: number;
  low: number;
  high: number;
  currency: string;
  explanation: string[];
};

type Segment = "economy" | "mainstream" | "truck-suv" | "luxury" | "premium";

// Typical new price per class, in USD. Deliberately coarse.
const NEW_PRICE_USD: Record<Segment, number> = {
  economy: 24_000,
  mainstream: 31_000,
  "truck-suv": 44_000,
  luxury: 56_000,
  premium: 85_000,
};
const SEGMENT_LABEL: Record<Segment, string> = {
  economy: "economy car",
  mainstream: "mainstream car",
  "truck-suv": "truck or SUV",
  luxury: "luxury car",
  premium: "premium or performance car",
};

const PREMIUM = new Set(["porsche", "land rover", "maserati", "bentley", "tesla", "jaguar", "genesis"]);
const LUXURY = new Set(["bmw", "mercedes-benz", "mercedes", "audi", "lexus", "acura", "infiniti", "cadillac", "volvo", "lincoln", "alfa romeo"]);
const ECONOMY = new Set(["kia", "hyundai", "nissan", "mitsubishi", "chevrolet", "suzuki", "fiat", "mini", "scion", "smart"]);

// Rough conversion from USD. Anything not listed is treated as USD.
const FROM_USD: Record<string, number> = { USD: 1, CAD: 1.37 };

const KM_PER_YEAR = 20_000;
const FIRST_YEAR_LOSS = 0.2;
const LATER_YEAR_LOSS = 0.1;
const FLOOR = 0.1;
const KM_ADJUST_PER_KM = 0.0000025; // 2.5% of value per 10,000 km away from the typical mileage
const KM_ADJUST_CAP = 0.3;
const RANGE = 0.15;

export function vehicleSegment(vehicle: Pick<VehicleInfo, "make" | "body">): Segment {
  const make = vehicle.make.trim().toLowerCase();
  if (PREMIUM.has(make)) return "premium";
  if (LUXURY.has(make)) return "luxury";
  if (/truck|pickup|sport utility|suv|van|crossover/i.test(vehicle.body ?? "")) return "truck-suv";
  if (ECONOMY.has(make)) return "economy";
  return "mainstream";
}

export function estimateVehicleValue(input: {
  vehicle: Pick<VehicleInfo, "year" | "make" | "model" | "body">;
  odometerKm: number;
  currency: string;
  now?: Date;
}): ValueEstimate {
  const { vehicle, odometerKm, currency } = input;
  const currentYear = (input.now ?? new Date()).getFullYear();
  const age = Math.max(0, currentYear - vehicle.year);
  const segment = vehicleSegment(vehicle);

  const retained = age === 0 ? 1 : Math.max(FLOOR, (1 - FIRST_YEAR_LOSS) * (1 - LATER_YEAR_LOSS) ** (age - 1));
  const expectedKm = Math.max(1, age) * KM_PER_YEAR;
  const kmAdjust = Math.max(-KM_ADJUST_CAP, Math.min(KM_ADJUST_CAP, (expectedKm - odometerKm) * KM_ADJUST_PER_KM));

  const fx = FROM_USD[currency] ?? 1;
  const roundTo = (n: number) => Math.round(n / 100) * 100;
  const value = NEW_PRICE_USD[segment] * fx * retained * (1 + kmAdjust);
  const base = Math.max(500, roundTo(value));

  const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  const km = new Intl.NumberFormat("en-US").format(Math.round(odometerKm));
  const kmNote =
    Math.abs(kmAdjust) < 0.01
      ? "mileage is about typical for its age"
      : kmAdjust > 0
        ? `lower mileage than typical raises it by about ${Math.round(kmAdjust * 100)}%`
        : `higher mileage than typical lowers it by about ${Math.round(-kmAdjust * 100)}%`;

  return {
    base,
    low: Math.max(500, roundTo(base * (1 - RANGE))),
    high: roundTo(base * (1 + RANGE)),
    currency,
    explanation: [
      `${vehicle.year} ${vehicle.make} ${vehicle.model}, treated as a ${SEGMENT_LABEL[segment]} (${fmt(NEW_PRICE_USD[segment] * fx)} typical new)`,
      `${age} year${age === 1 ? "" : "s"} old, so it keeps about ${Math.round(retained * 100)}% of that price`,
      `${km} km: ${kmNote}`,
      "Rough estimate only. Enter a real book or market value to replace it.",
    ],
  };
}
