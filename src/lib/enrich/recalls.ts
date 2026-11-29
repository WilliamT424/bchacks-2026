// Recalls by make/model/year via the NHTSA recalls API (PLAN.md §12.2), cached 24 h in recall_cache.
// Results are per model, not per VIN, so they may already be repaired: the UI must say so and link to
// the official VIN lookup.
import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { config } from "../config";
import { getDb } from "../db/client";
import { decodeJsonLenient, encodeJson } from "../db/json";
import { recallCache } from "../db/schema";
import { recallFixtureFor, recallKey } from "./fixtures";
import { fetchJson, LookupUnavailableError } from "./http";
import { RecallSchema, type Recall } from "./types";
import type { EnrichOptions } from "./vpic";

export const RECALL_LOOKUP_URL = "https://www.nhtsa.gov/recalls";
const RECALL_TTL_MS = 24 * 60 * 60 * 1000;
const RecallListSchema = z.array(RecallSchema);

export type RecallQuery = { make: string; model: string; year: number };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function mapRecalls(body: unknown, source: Recall["source"]): Recall[] {
  const results = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  const recalls: Recall[] = [];
  for (const item of results) {
    const r = (item ?? {}) as Record<string, unknown>;
    const campaignNumber = str(r.NHTSACampaignNumber);
    if (!campaignNumber) continue;
    recalls.push({
      campaignNumber,
      component: str(r.Component),
      summary: str(r.Summary),
      consequence: str(r.Consequence),
      remedy: str(r.Remedy),
      reportReceivedDate: str(r.ReportReceivedDate) || null,
      source,
    });
  }
  return recalls;
}

export type RecallLookup = { recalls: Recall[]; checkedAt: string };
type RecallOptions = EnrichOptions & { now?: Date };

export async function getRecalls(q: RecallQuery, opts: RecallOptions = {}): Promise<Recall[]> {
  return (await getRecallLookup(q, opts)).recalls;
}

// Throws LookupUnavailableError in live mode when the API can't be reached and nothing is cached.
// A stale cache entry is better than nothing, so it's used when the API is down. `checkedAt` is when the
// list was fetched from the source, so a cached list keeps its original time.
export async function getRecallLookup(q: RecallQuery, opts: RecallOptions = {}): Promise<RecallLookup> {
  const mode = opts.mode ?? config.NET_MODE;
  const now = opts.now ?? new Date();
  if (mode === "mock") {
    const fixture = recallFixtureFor(q.make, q.model, q.year);
    // Mock mode only knows the demo cars. An empty list here would claim a real car has no recalls.
    if (!fixture) throw new LookupUnavailableError("No recall data for this vehicle in mock mode");
    return { recalls: mapRecalls(fixture, "fixture"), checkedAt: now.toISOString() };
  }

  const db = opts.db ?? getDb();
  const key = recallKey(q.make, q.model, q.year);
  const cachedRow = db.select().from(recallCache).where(eq(recallCache.key, key)).get();
  const cached = cachedRow ? decodeJsonLenient(RecallListSchema, cachedRow.json, `recall_cache(${key})`) : null;
  if (cachedRow && cached && now.getTime() - Date.parse(cachedRow.fetchedAt) < RECALL_TTL_MS) return { recalls: cached, checkedAt: cachedRow.fetchedAt };

  const params = new URLSearchParams({ make: q.make, model: q.model, modelYear: String(q.year) });
  try {
    const body = await fetchJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${params}`);
    if (!body || typeof body !== "object" || !Array.isArray((body as Record<string, unknown>).results)) {
      throw new LookupUnavailableError("NHTSA recalls API returned an unexpected response shape");
    }
    const recalls = mapRecalls(body, "nhtsa");
    const row = { key, json: encodeJson(RecallListSchema, recalls), fetchedAt: now.toISOString() };
    db.insert(recallCache).values(row).onConflictDoUpdate({ target: recallCache.key, set: row }).run();
    return { recalls, checkedAt: row.fetchedAt };
  } catch (err) {
    if (err instanceof LookupUnavailableError && cachedRow && cached) return { recalls: cached, checkedAt: cachedRow.fetchedAt };
    throw err;
  }
}
