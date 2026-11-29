// Shared test data built from the hero scenario (PLAN.md §9.2 cleared-jetta).
import type { Appraisal } from "@/lib/db/appraisals";
import { evaluate } from "@/lib/rules/redflags";
import type { RedFlag } from "@/lib/rules/types";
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

// What the rules engine (§11) says about the hero car (no recalls, imperial units).
export const heroRedFlags: RedFlag[] = evaluate(heroScan, { units: "imperial", recalls: [] });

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
    recallsCheckedAt: null,
    diagnosis: null,
    parts: null,
    selection: null,
    estimate: null,
    order: null,
    scanError: null,
    bodyVin: null,
    ...overrides,
  };
}
