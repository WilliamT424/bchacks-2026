// Unit tests for the AI response cache helpers (PLAN.md §13.3, §17.1).
// readAiCache/writeAiCache get a minimal db stub instead of a real SQLite handle.

import { describe, expect, it, vi } from "vitest";
import { z } from "zod/v4";
import { cacheKey, readAiCache, stableStringify, writeAiCache } from "@/lib/ai/cache";
import type { Db } from "@/lib/db/client";
import { encodeJson } from "@/lib/db/json";
import { aiCache } from "@/lib/db/schema";

vi.mock("server-only", () => ({}));

// The real JSON codec from db/json is used: rows store the { schemaVersion, data } envelope.
const DiagnosisSchema = z.object({ summary: z.string(), severity: z.enum(["high", "medium", "info"]) });
type Diagnosis = z.infer<typeof DiagnosisSchema>;

const NOW = new Date("2026-11-20T12:00:00.000Z");

// Minimal db stub: select() returns `row`, insert() captures the value and the upsert options.
function makeDb(row?: Record<string, unknown>) {
  const inserted: Record<string, unknown>[] = [];
  const conflicts: Record<string, unknown>[] = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ get: () => row }) }) }),
    insert: () => ({
      values: (v: Record<string, unknown>) => ({
        onConflictDoUpdate: (o: Record<string, unknown>) => {
          conflicts.push(o);
          return { run: () => { inserted.push(v); } };
        },
      }),
    }),
  };
  return { db: db as unknown as Db, inserted, conflicts };
}

describe("stableStringify", () => {
  it("sorts object keys alphabetically", () => {
    expect(stableStringify({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
  });

  it("sorts nested objects at every level", () => {
    expect(stableStringify({ z: { y: 2, x: 1 }, a: 0 })).toBe('{"a":0,"z":{"x":1,"y":2}}');
  });

  it("keeps array order but still sorts objects inside arrays", () => {
    expect(stableStringify([{ b: 1, a: 2 }, 3])).toBe('[{"a":2,"b":1},3]');
  });

  it("drops undefined values but keeps null", () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(stableStringify({ a: null })).toBe('{"a":null}');
  });

  it("stringifies primitives", () => {
    expect(stableStringify("hi")).toBe('"hi"');
    expect(stableStringify(42)).toBe("42");
    expect(stableStringify(true)).toBe("true");
    expect(stableStringify(null)).toBe("null");
  });

  it("handles empty objects and arrays", () => {
    expect(stableStringify({})).toBe("{}");
    expect(stableStringify([])).toBe("[]");
  });

  it("handles deep nesting with mixed types and undefined at inner levels", () => {
    const deep = {
      a: { b: { c: [{ x: 1, y: undefined }, 2, { m: "s", z: null }], d: true }, e: undefined },
      f: 3,
    };
    expect(stableStringify(deep)).toBe('{"a":{"b":{"c":[{"x":1},2,{"m":"s","z":null}],"d":true}},"f":3}');
  });
});

describe("cacheKey", () => {
  it("is deterministic for the same input", () => {
    const first = cacheKey({ model: "diagnosis", payload: { dtc: "P0420" } });
    expect(cacheKey({ model: "diagnosis", payload: { dtc: "P0420" } })).toBe(first);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is invariant to object key order", () => {
    expect(cacheKey({ a: 1, b: 2 })).toBe(cacheKey({ b: 2, a: 1 }));
  });

  it("produces different keys for different values", () => {
    expect(cacheKey({ a: 1, b: 2 })).not.toBe(cacheKey({ a: 1, b: 3 }));
    expect(cacheKey({ a: 1, b: 2 })).not.toBe(cacheKey({ a: 1, b: 2, c: 0 }));
  });

  it("is a 64-char lowercase hex sha256 digest", () => {
    expect(cacheKey("any input")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("readAiCache", () => {
  it("returns the decoded value when a non-expired row exists", () => {
    const value: Diagnosis = { summary: "spark plug gap too wide", severity: "medium" };
    const row = {
      key: "k",
      kind: "diagnose",
      json: encodeJson(DiagnosisSchema, value),
      createdAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + 60_000).toISOString(),
    };
    const { db } = makeDb(row);
    expect(readAiCache(db, "k", DiagnosisSchema, NOW)).toEqual(value);
  });

  it("returns null when no row is found", () => {
    const { db } = makeDb(undefined);
    expect(readAiCache(db, "missing", DiagnosisSchema, NOW)).toBeNull();
  });

  it("returns null when the row is expired", () => {
    const row = {
      key: "k",
      kind: "diagnose",
      json: encodeJson(DiagnosisSchema, { summary: "stale", severity: "info" }),
      createdAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() - 1).toISOString(),
    };
    const { db } = makeDb(row);
    expect(readAiCache(db, "k", DiagnosisSchema, NOW)).toBeNull();
  });

  it("returns null at the exact expiry boundary", () => {
    const row = {
      key: "k",
      kind: "diagnose",
      json: encodeJson(DiagnosisSchema, { summary: "boundary", severity: "info" }),
      createdAt: NOW.toISOString(),
      expiresAt: NOW.toISOString(),
    };
    const { db } = makeDb(row);
    expect(readAiCache(db, "k", DiagnosisSchema, NOW)).toBeNull();
  });
});

describe("writeAiCache", () => {
  it("upserts with key, kind, createdAt, expiresAt and the encoded json", () => {
    const value: Diagnosis = { summary: "ignition coil wear", severity: "high" };
    const ttlMs = 24 * 60 * 60 * 1000;
    const { db, inserted, conflicts } = makeDb();
    writeAiCache(db, "key-1", "diagnose", DiagnosisSchema, value, NOW, ttlMs);

    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      key: "key-1",
      kind: "diagnose",
      createdAt: NOW.toISOString(),
      expiresAt: new Date(NOW.getTime() + ttlMs).toISOString(),
    });
    expect(typeof inserted[0].json).toBe("string");
    expect(inserted[0].json).toBe(encodeJson(DiagnosisSchema, value));

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ target: aiCache.key, set: inserted[0] });
  });
});
