// Diagnosis output schema (PLAN.md §13.4), the request sent to the model (§13.1), and the stored result.
// Use `import type` from client code.
import "server-only";
import { z } from "zod/v4";
import type { RedFlag } from "../db/schemas";
import type { VehicleInfo } from "../enrich/types";
import { DTC_CODE_PATTERN, type DtcKind, type ScanResult } from "../scan/types";

export const LikelihoodSchema = z.enum(["high", "medium", "low"]);
export type Likelihood = z.infer<typeof LikelihoodSchema>;
export const UrgencySchema = z.enum(["safety", "soon", "monitor", "cosmetic"]);
export type Urgency = z.infer<typeof UrgencySchema>;

export const PartNeedSchema = z.object({
  partType: z.string().min(1).max(80),
  position: z.string().max(60).optional(),
  qty: z.number().int().min(1).max(16),
  oemPreferred: z.boolean(),
  notes: z.string().max(240).optional(),
});
export type PartNeed = z.infer<typeof PartNeedSchema>;

export const CauseSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().min(1).max(80),
  likelihood: LikelihoodSchema,
  why: z.string().max(400),
  confirmBy: z.array(z.string().max(200)).min(1).max(4),
  repair: z.string().max(200),
  parts: z.array(PartNeedSchema).max(8),
  laborHours: z.object({ low: z.number().min(0).max(40), high: z.number().min(0).max(40) }),
});
export type Cause = z.infer<typeof CauseSchema>;

export const FindingSchema = z.object({
  code: z.string().regex(DTC_CODE_PATTERN),
  kinds: z.array(z.enum(["stored", "pending", "permanent"])).min(1),
  title: z.string().min(1).max(100),
  plainEnglish: z.string().max(500),
  urgency: UrgencySchema,
  driveable: z.enum(["yes", "yes-with-caution", "no"]),
  causes: z.array(CauseSchema).min(1).max(5),
  relatedCodes: z.array(z.string()).max(6),
});
export type Finding = z.infer<typeof FindingSchema>;

export const DiagnosisSchema = z.object({
  summaryForDealer: z.string().max(600),
  summaryForCustomer: z.string().max(600),
  findings: z.array(FindingSchema),
  generalNotes: z.array(z.string().max(240)).max(5),
  disclaimer: z.string().max(240),
});
export type Diagnosis = z.infer<typeof DiagnosisSchema>;

// kb/dtc.json entries (PLAN.md §13.2, Appendix A).
export const KbEntrySchema = z.object({
  code: z.string().regex(DTC_CODE_PATTERN),
  description: z.string().min(1),
  system: z.enum([
    "fuel-air",
    "ignition",
    "emissions",
    "evap",
    "cooling",
    "sensors",
    "idle",
    "electrical",
    "transmission",
    "network",
    "computer",
  ]),
  urgency: UrgencySchema,
  commonCauses: z.array(z.string().min(1)).min(1),
  relatedCodes: z.array(z.string()),
});
export type KbEntry = z.infer<typeof KbEntrySchema>;

// What the model sees (§13.1). No customer name, no VIN, no ids: vehicle data only.
export type DiagnosisRequest = {
  vehicle: Omit<VehicleInfo, "source"> | null;
  odometerKm: number;
  dtcs: Array<{ code: string; kind: DtcKind; kb?: KbEntry }>;
  freezeFrame: ScanResult["freezeFrame"];
  monitors: ScanResult["monitors"];
  sinceCleared: ScanResult["sinceCleared"];
  live: ScanResult["live"];
  redFlags: Array<Pick<RedFlag, "id" | "severity" | "title">>;
  region: string;
  // How to write distances in the text: miles or kilometres (config UNITS).
  units: "imperial" | "metric";
};

// What POST /api/appraisals/:id/diagnose returns and appraisals.diagnosis_json stores.
export const DiagnosisResultSchema = z.object({
  source: z.enum(["ai", "fixture", "kb-fallback"]),
  model: z.string().nullable(),
  promptVersion: z.string(),
  createdAt: z.string(),
  cached: z.boolean(),
  // User-facing notice, e.g. the "Smart diagnosis is offline" copy. null when nothing needs saying.
  notice: z.string().nullable(),
  // Codes with no KB entry: the UI labels their titles "AI description, unverified".
  unverifiedCodes: z.array(z.string()),
  // Post-validation fixes, for logs and the dev UI.
  warnings: z.array(z.string()),
  diagnosis: DiagnosisSchema,
});
export type DiagnosisResult = z.infer<typeof DiagnosisResultSchema>;
