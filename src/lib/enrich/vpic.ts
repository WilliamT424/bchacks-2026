// VIN decode via NHTSA vPIC (PLAN.md §12.1), cached forever in vin_cache. NET_MODE=mock reads fixtures.
import "server-only";
import { eq } from "drizzle-orm";
import { config } from "../config";
import { getDb, type Db } from "../db/client";
import { decodeJsonLenient, encodeJson } from "../db/json";
import { vinCache } from "../db/schema";
import { vpicFixtureFor } from "./fixtures";
import { fetchJson } from "./http";
import { VehicleInfoSchema, type VehicleInfo } from "./types";

export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;

export type EnrichOptions = { mode?: "mock" | "live"; db?: Db };

// "VOLKSWAGEN" → "Volkswagen", "MERCEDES-BENZ" → "Mercedes-Benz"; short acronyms like "BMW" stay as-is.
function displayCase(value: string): string {
  if (value !== value.toUpperCase() || value.length <= 3) return value;
  return value.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

const text = (v: string | undefined) => (v && v.trim() && v.trim() !== "Not Applicable" ? v.trim() : undefined);
const num = (v: string | undefined) => {
  const n = Number.parseFloat(v ?? "");
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

// Maps vPIC DecodeVinValues Results[0]. Returns null when year, make or model is missing.
export function mapVpicResult(r: Record<string, string>, source: "vpic" | "fixture"): VehicleInfo | null {
  const year = Number.parseInt(r.ModelYear ?? "", 10);
  const make = text(r.Make);
  const model = text(r.Model);
  if (!Number.isFinite(year) || !make || !model) return null;
  const displacement = num(r.DisplacementL);
  const cylinders = num(r.EngineCylinders);
  const candidate = {
    year,
    make: displayCase(make),
    model,
    trim: text(r.Trim) ?? text(r.Series),
    engine: {
      displacementL: displacement === undefined ? undefined : Math.round(displacement * 10) / 10,
      cylinders: cylinders === undefined ? undefined : Math.round(cylinders),
      code: text(r.EngineModel),
    },
    fuel: text(r.FuelTypePrimary),
    drive: text(r.DriveType),
    body: text(r.BodyClass),
    electrification: text(r.ElectrificationLevel),
    source,
  };
  const parsed = VehicleInfoSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function firstResult(body: unknown): Record<string, string> | null {
  const results = (body as { Results?: unknown } | null)?.Results;
  return Array.isArray(results) && results[0] && typeof results[0] === "object"
    ? (results[0] as Record<string, string>)
    : null;
}

// Returns null if the VIN can't be decoded (the user then enters the vehicle by hand).
// Throws LookupUnavailableError in live mode when vPIC can't be reached and nothing is cached.
export async function decodeVin(vin: string, opts: EnrichOptions = {}): Promise<VehicleInfo | null> {
  const mode = opts.mode ?? config.NET_MODE;
  const normalized = vin.trim().toUpperCase();
  if (mode === "mock") {
    const fixture = vpicFixtureFor(normalized);
    const result = fixture ? firstResult(fixture) : null;
    return result ? mapVpicResult(result, "fixture") : null;
  }

  const db = opts.db ?? getDb();
  const cached = db.select().from(vinCache).where(eq(vinCache.vin, normalized)).get();
  if (cached) {
    const vehicle = decodeJsonLenient(VehicleInfoSchema, cached.json, `vin_cache(${normalized})`);
    if (vehicle) return vehicle;
  }

  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(normalized)}?format=json`;
  const result = firstResult(await fetchJson(url));
  const vehicle = result ? mapVpicResult(result, "vpic") : null;
  if (vehicle) {
    const row = { vin: normalized, json: encodeJson(VehicleInfoSchema, vehicle), fetchedAt: new Date().toISOString() };
    db.insert(vinCache).values(row).onConflictDoUpdate({ target: vinCache.vin, set: row }).run();
  }
  return vehicle;
}
