// ai_cache: answers keyed by sha256 of the stable JSON of the request (PLAN.md §13.3, §17.1).
import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { z } from "zod/v4";
import type { Db } from "../db/client";
import { decodeJsonLenient, encodeJson } from "../db/json";
import { aiCache } from "../db/schema";

// JSON with object keys sorted at every level, so equal requests always hash the same.
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function cacheKey(parts: unknown): string {
  return createHash("sha256").update(stableStringify(parts)).digest("hex");
}

export function readAiCache<T>(db: Db, key: string, schema: z.ZodType<T>, now: Date): T | null {
  const row = db.select().from(aiCache).where(eq(aiCache.key, key)).get();
  if (!row || Date.parse(row.expiresAt) <= now.getTime()) return null;
  return decodeJsonLenient(schema, row.json, `ai_cache(${row.kind})`);
}

export function writeAiCache<T>(db: Db, key: string, kind: string, schema: z.ZodType<T>, value: T, now: Date, ttlMs: number): void {
  const row = {
    key,
    kind,
    json: encodeJson(schema, value),
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
  };
  db.insert(aiCache).values(row).onConflictDoUpdate({ target: aiCache.key, set: row }).run();
}
