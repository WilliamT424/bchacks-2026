// drizzle table definitions (PLAN.md §17.1). Timestamps are ISO-8601 strings. The matching
// CREATE TABLE statements live in client.ts and run at startup.
import "server-only";
import { blob, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// scanning and scan_failed are set by the phone (PUT /api/appraisals/:id/scan-status) around a Bluetooth scan.
export const APPRAISAL_STATUSES = ["draft", "scanning", "scan_failed", "scanned", "diagnosed", "estimated", "shared"] as const;
export type AppraisalStatus = (typeof APPRAISAL_STATUSES)[number];

export const appraisals = sqliteTable("appraisals", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  status: text("status", { enum: APPRAISAL_STATUSES }).notNull(),
  customerFirstName: text("customer_first_name"),
  userOdometerKm: real("user_odometer_km").notNull(),
  baseValueCents: integer("base_value_cents"),
  region: text("region").notNull(),
  vehicleJson: text("vehicle_json"),
  scanJson: text("scan_json"),
  redflagsJson: text("redflags_json"),
  recallsJson: text("recalls_json"),
  // When the stored recall list was fetched from its source; null when recalls weren't checked.
  recallsCheckedAt: text("recalls_checked_at"),
  diagnosisJson: text("diagnosis_json"),
  partsJson: text("parts_json"),
  estimateJson: text("estimate_json"),
  selectedCausesJson: text("selected_causes_json"),
  orderJson: text("order_json"),
  scenarioId: text("scenario_id"),
  // The error the phone reported with status scan_failed (cleared by the next scan).
  scanErrorJson: text("scan_error_json"),
  // The VIN from the door-jamb label, scanned or typed (issue #42). Kept across re-scans.
  bodyVinJson: text("body_vin_json"),
});

export const shareTokens = sqliteTable("share_tokens", {
  token: text("token").primaryKey(),
  appraisalId: text("appraisal_id").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  revoked: integer("revoked").notNull().default(0),
  showOffer: integer("show_offer").notNull().default(0),
});

// Signed scan reports. payload_json holds the exact canonical bytes that were signed.
export const signedReports = sqliteTable("signed_reports", {
  id: text("id").primaryKey(),
  appraisalId: text("appraisal_id").notNull(),
  payloadJson: text("payload_json").notNull(),
  signatureB64url: text("signature_b64url").notNull(),
  kid: text("kid").notNull(),
  createdAt: text("created_at").notNull(),
});

// Condition photos (issue #46). The bytes live in SQLite so `npm run db:reset` and deleting an appraisal
// remove them too. sha256 is of the exact stored bytes; a signed report lists it.
export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  appraisalId: text("appraisal_id").notNull(),
  createdAt: text("created_at").notNull(),
  mediaType: text("media_type").notNull(),
  label: text("label"),
  sha256: text("sha256").notNull(),
  data: blob("data", { mode: "buffer" }).notNull(),
});

export const vinCache = sqliteTable("vin_cache", {
  vin: text("vin").primaryKey(),
  json: text("json").notNull(),
  fetchedAt: text("fetched_at").notNull(),
});

export const recallCache = sqliteTable("recall_cache", {
  key: text("key").primaryKey(),
  json: text("json").notNull(),
  fetchedAt: text("fetched_at").notNull(),
});

export const aiCache = sqliteTable("ai_cache", {
  key: text("key").primaryKey(),
  kind: text("kind").notNull(),
  json: text("json").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

// The AI chat about one appraisal (docs/ai.md). Rows are listed in insertion order (rowid). `source` is set
// on assistant rows only: ai, fixture (mock mode) or unavailable (the AI failed; a polite fallback).
export const CHAT_ROLES = ["user", "assistant"] as const;
export const CHAT_SOURCES = ["ai", "fixture", "unavailable"] as const;
export const CHAT_AUDIENCES = ["dealer", "customer"] as const;
export const chatMessages = sqliteTable("chat_messages", {
  id: text("id").primaryKey(),
  appraisalId: text("appraisal_id").notNull(),
  role: text("role", { enum: CHAT_ROLES }).notNull(),
  content: text("content").notNull(),
  createdAt: text("created_at").notNull(),
  source: text("source", { enum: CHAT_SOURCES }),
  audience: text("audience", { enum: CHAT_AUDIENCES }).notNull().default("dealer"),
});

export const partsCache = sqliteTable("parts_cache", {
  key: text("key").primaryKey(),
  json: text("json").notNull(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});
