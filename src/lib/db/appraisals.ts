// Appraisal repository: typed reads and writes over the appraisals table (PLAN.md §17).
import "server-only";
import { desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { DiagnosisResultSchema, type DiagnosisResult } from "../ai/schemas";
import { RecallSchema, VehicleInfoSchema, type Recall, type VehicleInfo } from "../enrich/types";
import { EstimateSchema, type Estimate } from "../estimate/estimate";
import { OrderSchema, type Order } from "../order/order";
import { SelectionSchema, type Selection } from "../order/selection";
import { PartsResultListSchema, type PartsResult } from "../parts/types";
import { confidenceForScan, type TradeInConfidence } from "../rules/confidence";
import { ScanResultSchema, type ScanResult } from "../scan/types";
import { getDb, type Db } from "./client";
import { newAppraisalId } from "./ids";
import { decodeJsonLenient, encodeJson } from "./json";
import { appraisals, type AppraisalStatus } from "./schema";
import { RedFlagListSchema, type RedFlag } from "./schemas";

export const NewAppraisalSchema = z.object({
  userOdometerKm: z.number().positive().max(3_000_000),
  customerFirstName: z.string().trim().max(60).optional(),
  baseValueCents: z.number().int().nonnegative().max(10_000_000_000).optional(),
  region: z.string().trim().min(2).max(10).optional(),
});
export type NewAppraisal = z.infer<typeof NewAppraisalSchema>;

// What the phone reports when a scan fails (PUT /api/appraisals/:id/scan-status). `code` is normally an
// error catalog code (src/lib/errors/catalog.ts); `at` is set by the server.
export const ScanErrorSchema = z.object({
  code: z.string().trim().min(1).max(64),
  message: z.string().trim().min(1).max(500),
  step: z.string().trim().min(1).max(32).optional(),
  action: z.string().trim().min(1).max(300).optional(),
  at: z.string(),
});
export type ScanError = z.infer<typeof ScanErrorSchema>;

const RecallListSchema = z.array(RecallSchema);

// The door-jamb VIN (issue #42): normalized, with how it was entered and when.
export const BodyVinSchema = z.object({ value: z.string().length(17), source: z.enum(["barcode", "typed"]), at: z.string() });
export type BodyVin = z.infer<typeof BodyVinSchema>;

export type Appraisal = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: AppraisalStatus;
  customerFirstName: string | null;
  userOdometerKm: number;
  baseValueCents: number | null;
  region: string;
  scenarioId: string | null;
  vehicle: VehicleInfo | null;
  scan: ScanResult | null;
  redFlags: RedFlag[] | null;
  recalls: Recall[] | null;
  // When the recall list was fetched from its source. Null when not checked, or stored before this was kept.
  recallsCheckedAt: string | null;
  diagnosis: DiagnosisResult | null;
  parts: PartsResult[] | null;
  selection: Selection | null;
  estimate: Estimate | null;
  order: Order | null;
  // Set with status scan_failed; null otherwise.
  scanError: ScanError | null;
  bodyVin: BodyVin | null;
};

export type AppraisalSummary = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: AppraisalStatus;
  // For the dealer's own list only (issue #29). Never on the customer report, the signed report or the AI request.
  customerFirstName: string | null;
  userOdometerKm: number;
  scenarioId: string | null;
  vehicle: Pick<VehicleInfo, "year" | "make" | "model" | "trim"> | null;
  flagCounts: { high: number; medium: number; info: number };
  dtcCount: number;
  // Trade-in Confidence chip (§16.6 S1); null before a scan.
  confidence: TradeInConfidence | null;
};

// What PATCH /api/appraisals/:id may change (issue #25). null clears the optional ones.
export const AppraisalEditSchema = z
  .object({
    userOdometerKm: NewAppraisalSchema.shape.userOdometerKm,
    customerFirstName: z.string().trim().max(60).nullable(),
    baseValueCents: z.number().int().nonnegative().max(10_000_000_000).nullable(),
  })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Send at least one field to change." });
export type AppraisalEdit = z.infer<typeof AppraisalEditSchema>;

export type AppraisalPatch = Partial<
  Pick<
    Appraisal,
    "userOdometerKm" | "customerFirstName" | "baseValueCents" | "status" | "scenarioId" | "vehicle" | "scan" | "redFlags" | "recalls" | "recallsCheckedAt" | "diagnosis" | "parts" | "selection" | "estimate" | "order" | "scanError" | "bodyVin"
  >
>;

type Row = typeof appraisals.$inferSelect;

function rowToAppraisal(row: Row): Appraisal {
  const label = (column: string) => `appraisals.${column} (${row.id})`;
  return {
    id: row.id,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    status: row.status,
    customerFirstName: row.customerFirstName,
    userOdometerKm: row.userOdometerKm,
    baseValueCents: row.baseValueCents,
    region: row.region,
    scenarioId: row.scenarioId,
    vehicle: decodeJsonLenient(VehicleInfoSchema, row.vehicleJson, label("vehicle_json")),
    scan: decodeJsonLenient(ScanResultSchema, row.scanJson, label("scan_json")),
    redFlags: decodeJsonLenient(RedFlagListSchema, row.redflagsJson, label("redflags_json")),
    recalls: decodeJsonLenient(RecallListSchema, row.recallsJson, label("recalls_json")),
    recallsCheckedAt: row.recallsCheckedAt,
    diagnosis: decodeJsonLenient(DiagnosisResultSchema, row.diagnosisJson, label("diagnosis_json")),
    parts: decodeJsonLenient(PartsResultListSchema, row.partsJson, label("parts_json")),
    selection: decodeJsonLenient(SelectionSchema, row.selectedCausesJson, label("selected_causes_json")),
    estimate: decodeJsonLenient(EstimateSchema, row.estimateJson, label("estimate_json")),
    order: decodeJsonLenient(OrderSchema, row.orderJson, label("order_json")),
    scanError: decodeJsonLenient(ScanErrorSchema, row.scanErrorJson, label("scan_error_json")),
    bodyVin: decodeJsonLenient(BodyVinSchema, row.bodyVinJson, label("body_vin_json")),
  };
}

function encodeOrNull<T>(schema: z.ZodType<T>, value: T | null): string | null {
  return value === null ? null : encodeJson(schema, value);
}

export function createAppraisal(input: NewAppraisal, defaultRegion: string, db: Db = getDb()): Appraisal {
  const now = new Date().toISOString();
  const row: Row = {
    id: newAppraisalId(),
    createdAt: now,
    updatedAt: now,
    status: "draft",
    customerFirstName: input.customerFirstName ? input.customerFirstName : null,
    userOdometerKm: input.userOdometerKm,
    baseValueCents: input.baseValueCents ?? null,
    region: input.region ?? defaultRegion,
    vehicleJson: null,
    scanJson: null,
    redflagsJson: null,
    recallsJson: null,
    recallsCheckedAt: null,
    diagnosisJson: null,
    partsJson: null,
    estimateJson: null,
    selectedCausesJson: null,
    orderJson: null,
    scenarioId: null,
    scanErrorJson: null,
    bodyVinJson: null,
  };
  db.insert(appraisals).values(row).run();
  return rowToAppraisal(row);
}

export function getAppraisal(id: string, db: Db = getDb()): Appraisal | null {
  const row = db.select().from(appraisals).where(eq(appraisals.id, id)).get();
  return row ? rowToAppraisal(row) : null;
}

export function listAppraisals(limit = 50, db: Db = getDb()): AppraisalSummary[] {
  const rows = db.select().from(appraisals).orderBy(desc(appraisals.createdAt), desc(appraisals.id)).limit(limit).all();
  return rows.map((row) => {
    const a = rowToAppraisal(row);
    const flagCounts = { high: 0, medium: 0, info: 0 };
    for (const flag of a.redFlags ?? []) flagCounts[flag.severity]++;
    return {
      id: a.id,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      status: a.status,
      customerFirstName: a.customerFirstName,
      userOdometerKm: a.userOdometerKm,
      scenarioId: a.scenarioId,
      vehicle: a.vehicle
        ? { year: a.vehicle.year, make: a.vehicle.make, model: a.vehicle.model, trim: a.vehicle.trim }
        : null,
      flagCounts,
      dtcCount: new Set((a.scan?.dtcs ?? []).map((d) => d.code)).size,
      confidence: a.scan ? confidenceForScan(a.scan, a.redFlags ?? []) : null,
    };
  });
}

// Applies a partial update. JSON fields are validated before anything is written.
export function updateAppraisal(id: string, patch: AppraisalPatch, db: Db = getDb()): Appraisal | null {
  const set: Partial<Row> = { updatedAt: new Date().toISOString() };
  if (patch.userOdometerKm !== undefined) set.userOdometerKm = patch.userOdometerKm;
  if (patch.customerFirstName !== undefined) set.customerFirstName = patch.customerFirstName ? patch.customerFirstName : null;
  if (patch.baseValueCents !== undefined) set.baseValueCents = patch.baseValueCents;
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.scenarioId !== undefined) set.scenarioId = patch.scenarioId;
  if (patch.vehicle !== undefined) set.vehicleJson = encodeOrNull(VehicleInfoSchema, patch.vehicle);
  if (patch.scan !== undefined) set.scanJson = encodeOrNull(ScanResultSchema, patch.scan);
  if (patch.redFlags !== undefined) set.redflagsJson = encodeOrNull(RedFlagListSchema, patch.redFlags);
  if (patch.recalls !== undefined) set.recallsJson = encodeOrNull(RecallListSchema, patch.recalls);
  if (patch.recallsCheckedAt !== undefined) set.recallsCheckedAt = patch.recallsCheckedAt;
  if (patch.diagnosis !== undefined) set.diagnosisJson = encodeOrNull(DiagnosisResultSchema, patch.diagnosis);
  if (patch.parts !== undefined) set.partsJson = encodeOrNull(PartsResultListSchema, patch.parts);
  if (patch.selection !== undefined) set.selectedCausesJson = encodeOrNull(SelectionSchema, patch.selection);
  if (patch.estimate !== undefined) set.estimateJson = encodeOrNull(EstimateSchema, patch.estimate);
  if (patch.order !== undefined) set.orderJson = encodeOrNull(OrderSchema, patch.order);
  if (patch.scanError !== undefined) set.scanErrorJson = encodeOrNull(ScanErrorSchema, patch.scanError);
  if (patch.bodyVin !== undefined) set.bodyVinJson = encodeOrNull(BodyVinSchema, patch.bodyVin);
  const result = db.update(appraisals).set(set).where(eq(appraisals.id, id)).run();
  return result.changes > 0 ? getAppraisal(id, db) : null;
}

// Deletes the appraisal. Its share links and signed reports go with it (their foreign keys cascade), so
// the links stop opening and the report ids stop verifying. Returns false if there was no such appraisal.
export function deleteAppraisal(id: string, db: Db = getDb()): boolean {
  return db.delete(appraisals).where(eq(appraisals.id, id)).run().changes > 0;
}

// Deletes every demo appraisal (scenarioId set) and, through the cascading foreign keys, their share links
// and signed reports. Real cars never have a scenarioId, so they are kept. Returns how many were removed.
export function deleteDemoAppraisals(db: Db = getDb()): number {
  return db.delete(appraisals).where(isNotNull(appraisals.scenarioId)).run().changes;
}
