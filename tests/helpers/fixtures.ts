// Shared test data built from the hero scenario (PLAN.md §9.2 cleared-jetta).
import type { Appraisal } from "@/lib/db/appraisals";
import type { RedFlag } from "@/lib/db/schemas";
import { ScanResultSchema, type ScanResult } from "@/lib/scan/types";
import heroScanJson from "../fixtures/scans/cleared-jetta.json";

export const heroScan: ScanResult = ScanResultSchema.parse(heroScanJson);

export const heroVehicle = {
  year: 2014,
  make: "Volkswagen",
  model: "Jetta",
  trim: "SE",
  engine: { displacementL: 1.8, cylinders: 4, code: "1.8T" },
  fuel: "Gasoline",
  source: "fixture" as const,
};

// What the rules engine (§11) would say about the hero car. The engine isn't built yet.
export const heroRedFlags: RedFlag[] = [
  {
    id: "RF-PERMANENT-ONLY",
    severity: "high",
    title: "Hidden fault: P0420 still in memory",
    dealerText: "P0420 is in permanent memory with no stored codes.",
    customerText: "The warning light is off, but the car's computer still remembers a problem.",
    evidence: [{ label: "Permanent code", value: "P0420" }],
  },
  {
    id: "RF-CLEARED-RECENT",
    severity: "high",
    title: "Codes cleared 9 miles ago",
    dealerText: "Distance since codes cleared: 15 km.",
    customerText: "The car's fault memory was reset recently.",
    evidence: [{ label: "Distance since codes cleared", value: "15 km (9 mi)" }],
  },
];

export function makeAppraisal(overrides: Partial<Appraisal> = {}): Appraisal {
  return {
    id: "01TESTAPPRAISAL00000000000",
    createdAt: "2026-11-28T02:00:00.000Z",
    updatedAt: "2026-11-28T02:00:00.000Z",
    status: "scanned",
    customerFirstName: "Priya",
    userOdometerKm: 180890,
    baseValueCents: 900000,
    region: "US",
    scenarioId: "cleared-jetta",
    vehicle: heroVehicle,
    scan: heroScan,
    redFlags: heroRedFlags,
    recalls: [],
    diagnosis: null,
    parts: null,
    selection: null,
    estimate: null,
    order: null,
    ...overrides,
  };
}
