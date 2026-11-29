// @vitest-environment node
// Protects the parts pipeline (PLAN.md §14.2, §14.8): mock catalog results, provider failure → partial,
// search links when not ok, cache for live providers.

import { beforeEach, describe, expect, it, vi } from "vitest";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import type { Diagnosis } from "@/lib/ai/schemas";
import { openDb } from "@/lib/db/client";
import { mockCatalogProvider } from "@/lib/parts/providers/mock";
import { findParts, mergePartsResults } from "@/lib/parts/resolver";
import type { PartsProvider } from "@/lib/parts/types";
import { heroVehicle } from "../../helpers/fixtures";

const hero = heroFixture as Diagnosis;
let db: ReturnType<typeof openDb>["db"];
beforeEach(() => {
  db = openDb(":memory:").db;
});

const input = { vehicle: heroVehicle, region: "US", diagnosis: hero };

describe("mock catalog", () => {
  it("returns fixture offers for the hero needs, ranked as §15.4 expects", async () => {
    const results = await findParts(input, { db });
    expect(results.map((r) => r.needKey)).toEqual([
      "P0420:worn-cat:catalytic-converter:Bank 1",
      "P0420:o2-downstream:o2-sensor-downstream:Bank 1 Sensor 2",
    ]);
    const [cat, o2] = results;
    expect(cat).toMatchObject({ status: "ok", searchLinks: [], priceRange: { low: 520, high: 1450, currency: "USD" } });
    expect(cat.recommended).toMatchObject({ partNumber: "FX-CAT-1418", kind: "aftermarket", price: { amount: 520 }, source: "mock", verified: true });
    expect(cat.alternatives[0]).toMatchObject({ partNumber: "FX-06K131701", kind: "oem", price: { amount: 1450 } });
    expect(o2.recommended).toMatchObject({ kind: "oem", price: { amount: 95 } });
    expect(o2.priceRange).toEqual({ low: 48, high: 95, currency: "USD" });
  });

  it("marks every fixture offer as demo data", async () => {
    for (const r of await findParts(input, { db })) {
      for (const o of [r.recommended!, ...r.alternatives]) {
        expect(o.title).toContain("(fixture)");
        expect(o.supplier).toContain("(fixture)");
        expect(o.partNumber).toMatch(/^FX-/);
        expect(o.url).toMatch(/^https:\/\/example\.com\/fixture\//);
      }
    }
  });

  it("finds parts for a low-likelihood cause when asked by needKey", async () => {
    const [gasket] = await findParts({ ...input, needKeys: ["P0420:exhaust-leak:exhaust-gasket:"] }, { db });
    expect(gasket.recommended?.price?.amount).toBe(12);
  });

  it("returns status none with honest search links for an unknown vehicle", async () => {
    const [cat] = await findParts({ ...input, vehicle: { ...heroVehicle, model: "Golf" } }, { db });
    expect(cat.status).toBe("none");
    expect(cat.recommended).toBeNull();
    expect(cat.searchLinks[0].label).toBe("Search the web for this part");
    expect(cat.searchLinks[0].url).toContain(encodeURIComponent("2014 Volkswagen Golf 1.8L catalytic converter"));
  });
});

describe("provider failures and cache", () => {
  const failing: PartsProvider = {
    id: "claude-web",
    live: true,
    isEnabled: () => true,
    search: async () => {
      throw new Error("search unavailable");
    },
  };

  it("a throwing live provider gives partial results with providerErrors", async () => {
    const [cat] = await findParts(input, { db, providers: [mockCatalogProvider, failing] });
    expect(cat.status).toBe("partial");
    expect(cat.recommended?.source).toBe("mock");
    expect(cat.providerErrors).toEqual([{ provider: "claude-web", message: "search unavailable" }]);
    expect(cat.searchLinks).toHaveLength(1);
  });

  it("all providers failing → status error", async () => {
    const [cat] = await findParts(input, { db, providers: [failing] });
    expect(cat.status).toBe("error");
  });

  it("times out a slow provider", async () => {
    const slow: PartsProvider = { ...failing, search: () => new Promise(() => {}) };
    const [cat] = await findParts(input, { db, providers: [mockCatalogProvider, slow], timeoutMs: 20 });
    expect(cat.status).toBe("partial");
    expect(cat.providerErrors[0].message).toContain("timed out");
  });

  // Measured on 29 Nov 2026 against the live API for the hero car, with 4 web searches: 40 s of research and
  // 13 s to extract the offers. The whole search was cut off at 40 s, so it could never finish.
  it("gives a live provider time for a search that takes a minute", async () => {
    vi.useFakeTimers();
    try {
      const minuteLong: PartsProvider = {
        id: "claude-web",
        live: true,
        isEnabled: () => true,
        search: () => new Promise((resolve) => setTimeout(() => resolve([]), 60_000)),
      };
      const pending = findParts(input, { db, providers: [mockCatalogProvider, minuteLong] });
      await vi.advanceTimersByTimeAsync(60_000);
      const [cat] = await pending;
      expect(cat.providerErrors).toEqual([]);
      expect(cat.status).toBe("ok");
    } finally {
      vi.useRealTimers();
    }
  });

  it("caches live results for 24 h", async () => {
    const search = vi.fn(async () => []);
    const live: PartsProvider = { id: "claude-web", live: true, isEnabled: () => true, search };
    const now = new Date("2026-11-28T00:00:00Z");
    await findParts(input, { db, providers: [mockCatalogProvider, live], now });
    await findParts(input, { db, providers: [mockCatalogProvider, live], now: new Date("2026-11-28T20:00:00Z") });
    expect(search).toHaveBeenCalledTimes(2); // 2 needs, first run only
    await findParts(input, { db, providers: [mockCatalogProvider, live], now: new Date("2026-11-29T01:00:00Z") });
    expect(search).toHaveBeenCalledTimes(4);
  });

  it("skips disabled providers", async () => {
    const off: PartsProvider = { ...failing, isEnabled: () => false };
    const [cat] = await findParts(input, { db, providers: [mockCatalogProvider, off] });
    expect(cat.status).toBe("ok");
  });
});

describe("mergePartsResults", () => {
  it("replaces by needKey, keeps diagnosis order and drops stale keys", async () => {
    const first = await findParts(input, { db });
    const gasket = await findParts({ ...input, needKeys: ["P0420:exhaust-leak:exhaust-gasket:"] }, { db });
    const stale = { ...first[0], needKey: "P9999:x:y:" };
    const merged = mergePartsResults([gasket[0], stale, ...first], [first[1]], hero);
    expect(merged.map((r) => r.causeId)).toEqual(["worn-cat", "o2-downstream", "exhaust-leak"]);
  });
});
