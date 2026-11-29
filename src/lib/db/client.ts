// SQLite connection (better-sqlite3 + drizzle) at DATABASE_PATH. Tables are created at startup with
// CREATE TABLE IF NOT EXISTS, so there is no migration step. Server-only.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { config } from "../config";
import * as schema from "./schema";

const DDL = `
CREATE TABLE IF NOT EXISTS appraisals (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL,
  customer_first_name TEXT NULL,
  user_odometer_km REAL NOT NULL,
  base_value_cents INTEGER NULL,
  region TEXT NOT NULL,
  vehicle_json TEXT NULL,
  scan_json TEXT NULL,
  redflags_json TEXT NULL,
  recalls_json TEXT NULL,
  diagnosis_json TEXT NULL,
  parts_json TEXT NULL,
  estimate_json TEXT NULL,
  selected_causes_json TEXT NULL,
  order_json TEXT NULL,
  scenario_id TEXT NULL,
  scan_error_json TEXT NULL,
  body_vin_json TEXT NULL,
  recalls_checked_at TEXT NULL
);
CREATE INDEX IF NOT EXISTS appraisals_created_at ON appraisals (created_at);
CREATE TABLE IF NOT EXISTS share_tokens (
  token TEXT PRIMARY KEY,
  appraisal_id TEXT NOT NULL REFERENCES appraisals (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  show_offer INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS signed_reports (
  id TEXT PRIMARY KEY,
  appraisal_id TEXT NOT NULL REFERENCES appraisals (id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  signature_b64url TEXT NOT NULL,
  kid TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  appraisal_id TEXT NOT NULL REFERENCES appraisals (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  media_type TEXT NOT NULL,
  label TEXT NULL,
  sha256 TEXT NOT NULL,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_appraisal ON photos (appraisal_id);
CREATE TABLE IF NOT EXISTS vin_cache (vin TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS recall_cache (key TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ai_cache (
  key TEXT PRIMARY KEY, kind TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS parts_cache (
  key TEXT PRIMARY KEY, json TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  appraisal_id TEXT NOT NULL REFERENCES appraisals (id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  source TEXT NULL,
  audience TEXT NOT NULL DEFAULT 'dealer'
);
CREATE INDEX IF NOT EXISTS chat_messages_appraisal ON chat_messages (appraisal_id);
`;

// Columns added after a database may already exist. CREATE TABLE IF NOT EXISTS doesn't add them, so
// an older ./data/app.db gets them here (or run `npm run db:reset`).
const ADDED_COLUMNS: Array<{ table: string; column: string; type: string }> = [
  { table: "appraisals", column: "scan_error_json", type: "TEXT NULL" },
  { table: "appraisals", column: "body_vin_json", type: "TEXT NULL" },
  { table: "appraisals", column: "recalls_checked_at", type: "TEXT NULL" },
];

function addMissingColumns(sqlite: Database.Database): void {
  for (const { table, column, type } of ADDED_COLUMNS) {
    const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!columns.some((c) => c.name === column)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}

export type Db = BetterSQLite3Database<typeof schema>;
type Handle = { sqlite: Database.Database; db: Db };

export function openDb(file: string): Handle {
  const inMemory = file === ":memory:";
  if (!inMemory) fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const sqlite = new Database(file);
  if (!inMemory) sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(DDL);
  addMissingColumns(sqlite);
  return { sqlite, db: drizzle(sqlite, { schema }) };
}

// Kept on globalThis so Next.js dev hot reloads reuse one connection.
const holder = globalThis as typeof globalThis & { __tradeInTruthDb?: Handle };

export function getDb(): Db {
  if (!holder.__tradeInTruthDb) holder.__tradeInTruthDb = openDb(config.DATABASE_PATH);
  return holder.__tradeInTruthDb.db;
}

// Closes the shared connection. With DATABASE_PATH=":memory:" (tests) the next getDb() starts empty.
export function closeDb(): void {
  holder.__tradeInTruthDb?.sqlite.close();
  holder.__tradeInTruthDb = undefined;
}
