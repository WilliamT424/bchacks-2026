// parts_cache (PLAN.md §14.9): ranked offers per vehicle × part type × position × region, 24 h.
import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { cacheKey } from "../ai/cache";
import type { Db } from "../db/client";
import { decodeJsonLenient, encodeJson } from "../db/json";
import { partsCache } from "../db/schema";
import { PartOfferSchema, type PartQuery } from "./types";

export const PARTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const CachedOffersSchema = z.object({ offers: z.array(PartOfferSchema), retrievedAt: z.string() });
export type CachedOffers = z.infer<typeof CachedOffersSchema>;

export function partsCacheKey(q: Pick<PartQuery, "vehicle" | "partType" | "position" | "region">): string {
  const v = q.vehicle;
  const engineKey = [v.engine.displacementL ?? "", v.engine.cylinders ?? "", v.engine.code ?? ""].join("/");
  return cacheKey([v.year, v.make.toLowerCase(), v.model.toLowerCase(), v.trim ?? "", engineKey, q.partType.id, q.position ?? "", q.region].join("|"));
}

export function readPartsCache(db: Db, key: string, now: Date): CachedOffers | null {
  const row = db.select().from(partsCache).where(eq(partsCache.key, key)).get();
  if (!row || Date.parse(row.expiresAt) <= now.getTime()) return null;
  return decodeJsonLenient(CachedOffersSchema, row.json, "parts_cache");
}

export function writePartsCache(db: Db, key: string, value: CachedOffers, now: Date): void {
  const row = {
    key,
    json: encodeJson(CachedOffersSchema, value),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PARTS_CACHE_TTL_MS).toISOString(),
  };
  db.insert(partsCache).values(row).onConflictDoUpdate({ target: partsCache.key, set: row }).run();
}
