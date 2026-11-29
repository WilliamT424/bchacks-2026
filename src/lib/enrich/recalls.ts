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

// Throws LookupUnavailableError in live mode when the API can't be reached and nothing is cached.
// A stale cache entry is better than nothing, so it's used when the API is down.
export async function getRecalls(q: RecallQuery, opts: EnrichOptions & { now?: Date } = {}): Promise<Recall[]> {
  const mode = opts.mode ?? config.NET_MODE;
  if (mode === "mock") {
    const fixture = recallFixtureFor(q.make, q.model, q.year);
    return fixture ? mapRecalls(fixture, "fixture") : [];
  }

  const db = opts.db ?? getDb();
  const now = opts.now ?? new Date();
  const key = recallKey(q.make, q.model, q.year);
  const cachedRow = db.select().from(recallCache).where(eq(recallCache.key, key)).get();
  const cached = cachedRow ? decodeJsonLenient(RecallListSchema, cachedRow.json, `recall_cache(${key})`) : null;
  if (cachedRow && cached && now.getTime() - Date.parse(cachedRow.fetchedAt) < RECALL_TTL_MS) return cached;

  const params = new URLSearchParams({ make: q.make, model: q.model, modelYear: String(q.year) });
  try {
    const body = await fetchJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${params}`);
    if (!body || typeof body !== "object" || !Array.isArray((body as Record<string, unknown>).results)) {
      throw new LookupUnavailableError("NHTSA recalls API returned an unexpected response shape");
    }
    const recalls = mapRecalls(body, "nhtsa");
    const row = { key, json: encodeJson(RecallListSchema, recalls), fetchedAt: now.toISOString() };
    db.insert(recallCache).values(row).onConflictDoUpdate({ target: recallCache.key, set: row }).run();
    return recalls;
  } catch (err) {
    if (err instanceof LookupUnavailableError && cached) return cached;
    throw err;
  }
}
