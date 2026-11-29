// Demo scenarios (PLAN.md §9.2): ready-made ScanResults for demo mode, so the whole flow works without
// a car or an adapter. DEMO DATA: synthetic scans of demo cars with synthetic VINs, not real vehicles.
// Pure and isomorphic (JSON + zod), so the browser can import them too. Every scan is validated against
// the ScanResult schema when this module loads.
import { z } from "zod/v4";
import type { ConfidenceLevel } from "../rules/confidence";
import type { RedFlagId } from "../rules/types";
import { ScanResultSchema, type ScanResult } from "../scan/types";
import cleanCivic from "./scenarios/clean-civic.json";
import clearedJettaHandover from "./scenarios/cleared-jetta-handover.json";
import clearedJetta from "./scenarios/cleared-jetta.json";
import failedScan from "./scenarios/failed-scan.json";
import incompleteScan from "./scenarios/incomplete-scan.json";
import leanCamry from "./scenarios/lean-camry.json";
import misfireF150 from "./scenarios/misfire-f150.json";
import repairedJetta from "./scenarios/repaired-jetta.json";

export const DEMO_NOTICE = "Demo data: synthetic scans of demo cars, not real vehicles.";

export const DEMO_SCENARIO_IDS = ["cleared-jetta", "misfire-f150", "lean-camry", "clean-civic", "incomplete-scan", "failed-scan", "repaired-jetta"] as const;
export type DemoScenarioId = (typeof DEMO_SCENARIO_IDS)[number];

// What the browser reports when a scan fails before there is any result (connect or handshake).
export const ScanFailureSchema = z.object({
  step: z.string(),
  error: z.object({ code: z.string(), message: z.string(), action: z.string().optional() }),
});
export type ScanFailure = z.infer<typeof ScanFailureSchema>;

export type DemoScenario = {
  id: DemoScenarioId;
  title: string;
  description: string;
  hero: boolean;
  vehicleLabel: string;
  userOdometerKm: number;
  // What the server produces for this scenario in mock mode (NET_MODE=mock fixtures for VIN and recalls).
  expected: {
    outcome: "scan" | "failed";
    redFlags: RedFlagId[];
    confidence: ConfidenceLevel | null;
    errorCode: string | null;
  };
  scan: ScanResult | null;
  failure: ScanFailure | null;
};

const scan = (json: unknown): ScanResult => ScanResultSchema.parse(json);

const SCENARIOS: DemoScenario[] = [
  {
    id: "cleared-jetta",
    title: "Recently cleared codes",
    description:
      "2014 Volkswagen Jetta 1.8T. Looks perfect: warning light off, no stored codes. But the codes were cleared 15 km ago and P0420 is still in permanent memory.",
    hero: true,
    vehicleLabel: "2014 Volkswagen Jetta 1.8T",
    userOdometerKm: 180890,
    expected: { outcome: "scan", redFlags: ["RF-PERMANENT-ONLY", "RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE", "RF-RECALLS"], confidence: "low", errorCode: null },
    scan: scan(clearedJetta),
    failure: null,
  },
  {
    id: "misfire-f150",
    title: "Misfire",
    description: "2012 Ford F-150 5.0 V8. An obvious misfire with the check-engine light on: P0301 and P0300, driven 140 km with the light on.",
    hero: false,
    vehicleLabel: "2012 Ford F-150 5.0 V8",
    userOdometerKm: 226917,
    expected: { outcome: "scan", redFlags: ["RF-MIL-ON", "RF-MIL-DISTANCE", "RF-PENDING", "RF-MONITORS-INCOMPLETE", "RF-RECALLS"], confidence: "low", errorCode: null },
    scan: scan(misfireF150),
    failure: null,
  },
  {
    id: "lean-camry",
    title: "Lean and EVAP leak",
    description: "2015 Toyota Camry 2.5. Two common, fairly cheap faults: P0171 (running lean) and P0442 (small fuel vapor leak).",
    hero: false,
    vehicleLabel: "2015 Toyota Camry 2.5",
    userOdometerKm: 155301,
    expected: { outcome: "scan", redFlags: ["RF-MIL-ON", "RF-MIL-DISTANCE", "RF-MONITORS-INCOMPLETE"], confidence: "low", errorCode: null },
    scan: scan(leanCamry),
    failure: null,
  },
  {
    id: "clean-civic",
    title: "Clean car",
    description: "2017 Honda Civic 2.0. No codes, every self-test finished, and the engine computer's odometer matches the dashboard.",
    hero: false,
    vehicleLabel: "2017 Honda Civic 2.0",
    userOdometerKm: 93342,
    expected: { outcome: "scan", redFlags: [], confidence: "high", errorCode: null },
    scan: scan(cleanCivic),
    failure: null,
  },
  {
    id: "incomplete-scan",
    title: "Incomplete scan",
    description:
      "An older car that doesn't report its VIN or reset counters, and Bluetooth drops before live data. Shows the partial-results state: type the VIN, reconnect to finish.",
    hero: false,
    vehicleLabel: "Unknown car (no VIN reported)",
    userOdometerKm: 150000,
    expected: { outcome: "scan", redFlags: ["RF-MONITORS-INCOMPLETE", "RF-SCAN-INCOMPLETE"], confidence: "medium", errorCode: null },
    scan: scan(incompleteScan),
    failure: null,
  },
  {
    id: "failed-scan",
    title: "Car not answering",
    description: "The ignition is off, so the car doesn't answer the adapter. There is no scan result, only the error the browser reports.",
    hero: false,
    vehicleLabel: "Unknown car",
    userOdometerKm: 120000,
    expected: { outcome: "failed", redFlags: [], confidence: null, errorCode: failedScan.error.code },
    scan: null,
    failure: ScanFailureSchema.parse(failedScan),
  },
  {
    id: "repaired-jetta",
    title: "Jetta after the repair",
    description:
      "The 2014 Jetta again, 460 km later: P0420 is gone and every self-test has finished. Sign the first Jetta before this one to compare the two.",
    hero: false,
    vehicleLabel: "2014 Volkswagen Jetta 1.8T",
    userOdometerKm: 181350,
    expected: { outcome: "scan", redFlags: ["RF-RECALLS"], confidence: "high", errorCode: null },
    scan: scan(repairedJetta),
    failure: null,
  },
];

export function listDemoScenarios(): DemoScenario[] {
  return SCENARIOS;
}

export function getDemoScenario(id: string): DemoScenario | null {
  return SCENARIOS.find((s) => s.id === id) ?? null;
}

// A fresh copy of the scenario's scan, stamped as if it finished `now`.
export function demoScanAt(scenario: DemoScenario, now: Date = new Date()): ScanResult | null {
  if (!scenario.scan) return null;
  const copy = structuredClone(scenario.scan);
  copy.finishedAt = now.toISOString();
  copy.startedAt = new Date(now.getTime() - copy.durationMs).toISOString();
  return copy;
}

// The hero car scanned again at handover (issue #43): 240 km later, codes cleared again, P0420 still in
// permanent memory and a new pending P0456. Not a scenario of its own: it is only for comparing with the
// hero's signed report, so the comparison can be shown without a car.
export const HANDOVER_DEMO_SCAN: ScanResult = scan(clearedJettaHandover);

export function handoverDemoScanAt(now: Date = new Date()): ScanResult {
  const copy = structuredClone(HANDOVER_DEMO_SCAN);
  copy.finishedAt = now.toISOString();
  copy.startedAt = new Date(now.getTime() - copy.durationMs).toISOString();
  return copy;
}
