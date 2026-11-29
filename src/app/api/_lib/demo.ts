// Shared helpers for the public demo routes (/api/demo/**). Demo mode is a P0 feature, so these work in
// production too; every response says it is demo data. Vehicle and recall lookups for demo scans always
// use the fixtures (synthetic VINs mean nothing to the live NHTSA services).
import "server-only";
import { z } from "zod/v4";
import { config } from "@/lib/config";
import { createAppraisal, updateAppraisal, type Appraisal } from "@/lib/db/appraisals";
import { DEMO_NOTICE, demoScanAt, getDemoScenario, type DemoScenario } from "@/lib/demo";
import { enrichScan } from "@/lib/enrich/enrich";
import { apiError } from "./http";
import { evaluateRedFlags } from "./redflags";
import { saveScan } from "./scan";

export const DEMO_ENRICH = { mode: "mock" } as const;

// Spread into every demo response.
export const demoLabel = () => ({ demo: true as const, notice: DEMO_NOTICE });

export const ScenarioIdSchema = z.string().trim().min(1).max(64);

export function requireScenario(id: string): DemoScenario {
  const scenario = getDemoScenario(id);
  if (!scenario) throw apiError("scenario_not_found", `There is no demo scenario called "${id}".`);
  return scenario;
}

// An unsaved appraisal for a demo scan, built the same way PUT scan would build it. Used for report
// examples, which are signed but never stored.
export async function demoAppraisal(scenario: DemoScenario, now: Date): Promise<Appraisal> {
  const scan = demoScanAt(scenario, now);
  if (!scan) throw apiError("scan_required", "This demo scenario has no scan result, so it can't have a report.");
  const { vehicle, recalls, recallsCheckedAt = null } = await enrichScan(scan, null, DEMO_ENRICH);
  const iso = now.toISOString();
  return {
    id: `demo-${scenario.id}`,
    createdAt: iso,
    updatedAt: iso,
    status: "scanned",
    customerFirstName: null,
    userOdometerKm: scenario.userOdometerKm,
    baseValueCents: null,
    region: config.REGION,
    scenarioId: scenario.id,
    vehicle,
    scan,
    redFlags: evaluateRedFlags(scan, vehicle, recalls),
    recalls,
    recallsCheckedAt,
    diagnosis: null,
    parts: null,
    selection: null,
    estimate: null,
    order: null,
    scanError: null,
    bodyVin: null,
  };
}

// Creates and stores an appraisal with the scenario's scan (or, for failed-scan, its error).
// Used by POST /api/demo/appraisals and POST /api/demo/reset.
export async function createDemoAppraisal(
  scenario: DemoScenario,
  opts: { customerFirstName?: string; baseValueCents?: number } = {},
): Promise<{ id: string; status: "scanned" | "scan_failed" }> {
  const appraisal = createAppraisal(
    { userOdometerKm: scenario.userOdometerKm, customerFirstName: opts.customerFirstName, baseValueCents: opts.baseValueCents },
    config.REGION,
  );
  const scan = demoScanAt(scenario);
  if (!scan) {
    // failed-scan: no result, so the appraisal records the failure the phone would have reported.
    const failure = scenario.failure!;
    const scanError = { ...failure.error, step: failure.step, at: new Date().toISOString() };
    updateAppraisal(appraisal.id, { status: "scan_failed", scenarioId: scenario.id, scanError });
    return { id: appraisal.id, status: "scan_failed" };
  }
  await saveScan(appraisal, scan, DEMO_ENRICH);
  return { id: appraisal.id, status: "scanned" };
}
