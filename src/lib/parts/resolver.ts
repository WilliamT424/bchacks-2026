// Parts finder pipeline (PLAN.md §14.2): needs → cache → providers in parallel (each with a timeout)
// → merge + rank → PartsResult per need. At most 3 needs run at once.
import "server-only";
import type { Diagnosis } from "../ai/schemas";
import { config } from "../config";
import { getDb, type Db } from "../db/client";
import type { VehicleInfo } from "../enrich/types";
import { readPartsCache, writePartsCache, partsCacheKey } from "./cache";
import { defaultNeeds, listNeeds, type PartNeedRef } from "./needs";
import { claudeWebProvider } from "./providers/claudeWeb";
import { mockCatalogProvider } from "./providers/mock";
import { pickOffers, priceRangeFor, rankOffers } from "./rank";
import { searchLinksFor } from "./searchLinks";
import type { PartOffer, PartQuery, PartsProvider, PartsResult, VehicleForParts } from "./types";

const MOCK_TIMEOUT_MS = 2_000;
// One live provider's whole search for one need: web research, then extraction (their own limits are in
// providers/claudeWeb.ts). It was 40 s, less than the 53 s a real search took, so live searches never finished.
export const LIVE_TIMEOUT_MS = 90_000;
const CONCURRENCY = 3;

// The Claude web provider switches itself on only when AI_MODE=live. eBay (P1) isn't built.
export function defaultProviders(): PartsProvider[] {
  return [mockCatalogProvider, claudeWebProvider];
}

export type FindPartsInput = {
  vehicle: VehicleInfo | null;
  vin?: string | null;
  region: string;
  diagnosis: Diagnosis;
  // Specific needs (any likelihood, e.g. "Find parts" on a low cause). Default: §14.9 selection.
  needKeys?: string[];
};

export type FindPartsOptions = { providers?: PartsProvider[]; db?: Db; now?: Date; timeoutMs?: number };

function toVehicle(v: VehicleInfo): VehicleForParts {
  return { year: v.year, make: v.make, model: v.model, trim: v.trim, engine: v.engine };
}

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`timed out after ${ms} ms`));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

export function buildPartsResult(
  need: PartNeedRef,
  vehicle: VehicleForParts | null,
  offers: PartOffer[],
  providerErrors: PartsResult["providerErrors"],
  providersRun: number,
  retrievedAt: string,
  currency: string,
): PartsResult {
  const ranked = rankOffers(offers, need.preferOem);
  const { recommended, alternatives } = pickOffers(ranked);
  let status: PartsResult["status"];
  if (recommended) status = providerErrors.length ? "partial" : "ok";
  else status = providersRun > 0 && providerErrors.length >= providersRun ? "error" : "none";
  return {
    needKey: need.needKey,
    findingCode: need.findingCode,
    causeId: need.causeId,
    partIndex: need.partIndex,
    partType: need.partType,
    taxonomyMatch: need.taxonomyMatch,
    position: need.position,
    qty: need.qty,
    recommended,
    alternatives,
    priceRange: recommended ? priceRangeFor([recommended, ...alternatives], need.qty, currency) : null,
    status,
    searchLinks: status === "ok" ? [] : searchLinksFor(vehicle, need.partType, need.position),
    providerErrors,
    retrievedAt,
  };
}

async function resolveNeed(
  need: PartNeedRef,
  vehicle: VehicleForParts | null,
  input: FindPartsInput,
  providers: PartsProvider[],
  opts: Required<Pick<FindPartsOptions, "db" | "now">> & { timeoutMs?: number },
): Promise<PartsResult> {
  const nowIso = opts.now.toISOString();
  if (!vehicle) {
    return buildPartsResult(need, null, [], [{ provider: "all", message: "Vehicle unknown: enter the year, make and model first" }], 0, nowIso, config.CURRENCY);
  }
  const query: PartQuery = {
    vehicle,
    vin: input.vin ?? undefined,
    partType: need.partType,
    position: need.position,
    qty: need.qty,
    region: input.region,
    currency: config.CURRENCY,
    preferOem: need.preferOem,
  };

  const useCache = providers.some((p) => p.live);
  const key = partsCacheKey(query);
  if (useCache) {
    const hit = readPartsCache(opts.db, key, opts.now);
    if (hit) return buildPartsResult(need, vehicle, hit.offers, [], providers.length, hit.retrievedAt, config.CURRENCY);
  }

  const timeoutMs = opts.timeoutMs ?? (useCache ? LIVE_TIMEOUT_MS : MOCK_TIMEOUT_MS);
  const settled = await Promise.allSettled(providers.map((p) => withTimeout((signal) => p.search(query, signal), timeoutMs)));
  const offers: PartOffer[] = [];
  const errors: PartsResult["providerErrors"] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") offers.push(...s.value);
    else errors.push({ provider: providers[i].id, message: s.reason instanceof Error ? s.reason.message : "failed" });
  });
  if (useCache && errors.length === 0) writePartsCache(opts.db, key, { offers, retrievedAt: nowIso }, opts.now);
  return buildPartsResult(need, vehicle, offers, errors, providers.length, nowIso, config.CURRENCY);
}

export async function findParts(input: FindPartsInput, opts: FindPartsOptions = {}): Promise<PartsResult[]> {
  const all = listNeeds(input.diagnosis);
  const needs = input.needKeys
    ? all.filter((n) => input.needKeys!.includes(n.needKey))
    : defaultNeeds(all, config.PARTS_MAX_NEEDS_PER_APPRAISAL);
  const providers = (opts.providers ?? defaultProviders()).filter((p) => p.isEnabled(config));
  const vehicle = input.vehicle ? toVehicle(input.vehicle) : null;
  const ctx = { db: opts.db ?? getDb(), now: opts.now ?? new Date(), timeoutMs: opts.timeoutMs };
  return mapLimit(needs, CONCURRENCY, (need) => resolveNeed(need, vehicle, input, providers, ctx));
}

// Replaces results with the same needKey and keeps diagnosis order.
export function mergePartsResults(existing: PartsResult[], fresh: PartsResult[], diagnosis: Diagnosis): PartsResult[] {
  const byKey = new Map(existing.map((r) => [r.needKey, r]));
  for (const r of fresh) byKey.set(r.needKey, r);
  const order = new Map(listNeeds(diagnosis).map((n, i) => [n.needKey, i]));
  return [...byKey.values()]
    .filter((r) => order.has(r.needKey))
    .sort((a, b) => order.get(a.needKey)! - order.get(b.needKey)!);
}
