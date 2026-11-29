// Merge, dedupe and rank offers for one need (PLAN.md §14.7). Pure.
import { hostOf, normalizeUrl } from "./verifyUrls";
import type { Fitment, PartOffer } from "./types";

const FITMENT_SCORE: Record<Fitment, number> = { confirmed: 100, likely: 60, check: 20 };

export function normalizePartNumber(partNumber: string): string {
  return partNumber.toUpperCase().replace(/[\s\-.]/g, "");
}

function bestFitment(a: Fitment, b: Fitment): Fitment {
  return FITMENT_SCORE[a] >= FITMENT_SCORE[b] ? a : b;
}

function groupKey(o: PartOffer, i: number): string {
  if (o.partNumber) return `pn:${normalizePartNumber(o.partNumber)}`;
  const url = o.url ? normalizeUrl(o.url) : null;
  return url ? `url:${url}` : `solo:${i}`;
}

// Steps 1-3: one offer per part number (or URL); the group's fitment is the best of its members, and
// a part number seen on ≥2 independent domains counts as confirmed.
export function mergeOffers(offers: PartOffer[]): PartOffer[] {
  const groups = new Map<string, PartOffer[]>();
  offers.forEach((o, i) => {
    const key = groupKey(o, i);
    groups.set(key, [...(groups.get(key) ?? []), o]);
  });
  return [...groups.entries()].map(([key, members]) => {
    // Representative: verified first, then priced, then best fitment.
    const rep = [...members].sort(
      (a, b) =>
        Number(b.verified) - Number(a.verified) ||
        Number(Boolean(b.price)) - Number(Boolean(a.price)) ||
        FITMENT_SCORE[b.fitment] - FITMENT_SCORE[a.fitment],
    )[0];
    let fitment = members.reduce<Fitment>((f, m) => bestFitment(f, m.fitment), "check");
    const domains = new Set(members.map((m) => (m.url ? hostOf(m.url) : null)).filter(Boolean));
    if (key.startsWith("pn:") && domains.size >= 2) fitment = "confirmed";
    return {
      ...rep,
      fitment,
      partNumberNormalized: rep.partNumber ? normalizePartNumber(rep.partNumber) : rep.partNumberNormalized,
    };
  });
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// Step 4. Exported for tests.
export function scoreOffers(offers: PartOffer[], preferOem: boolean): Map<PartOffer, number> {
  const oemMedian = median(offers.filter((o) => o.kind === "oem" && o.price).map((o) => o.price!.amount));
  const scores = new Map<PartOffer, number>();
  for (const o of offers) {
    let score = FITMENT_SCORE[o.fitment] + (o.verified ? 20 : 0);
    if (preferOem) {
      if (o.kind === "oem") score += 15;
    } else if (o.kind === "aftermarket" && o.price && oemMedian !== null && o.price.amount < oemMedian) {
      score += 10;
    }
    if (o.price) {
      const tier = offers.filter((x) => x.fitment === o.fitment && x.price).map((x) => x.price!.amount);
      const min = Math.min(...tier);
      const max = Math.max(...tier);
      score += max === min ? 15 : (15 * (max - o.price.amount)) / (max - min);
    } else {
      score -= 10;
    }
    scores.set(o, score);
  }
  return scores;
}

// Steps 4-5: best first. Ties go to OEM when preferred, else to the cheaper offer.
export function rankOffers(offers: PartOffer[], preferOem: boolean): PartOffer[] {
  const merged = mergeOffers(offers);
  const scores = scoreOffers(merged, preferOem);
  const price = (o: PartOffer) => o.price?.amount ?? Number.POSITIVE_INFINITY;
  return merged.sort(
    (a, b) =>
      scores.get(b)! - scores.get(a)! ||
      (preferOem ? Number(b.kind === "oem") - Number(a.kind === "oem") : 0) ||
      price(a) - price(b) ||
      a.title.localeCompare(b.title),
  );
}

// Step 5: recommended = top; alternatives = the next 3, with at least one of a different kind if any.
export function pickOffers(ranked: PartOffer[]): { recommended: PartOffer | null; alternatives: PartOffer[] } {
  if (ranked.length === 0) return { recommended: null, alternatives: [] };
  const [recommended, ...rest] = ranked;
  const alternatives = rest.slice(0, 3);
  const differentKind = (o: PartOffer) => o.kind !== recommended.kind;
  if (alternatives.length === 3 && !alternatives.some(differentKind)) {
    const other = rest.slice(3).find(differentKind);
    if (other) alternatives[2] = other;
  }
  return { recommended, alternatives };
}

// Step 6: min..max unit price of the recommended + alternatives, × qty.
export function priceRangeFor(
  offers: PartOffer[],
  qty: number,
  currency: string,
): { low: number; high: number; currency: string } | null {
  if (!Number.isFinite(qty) || qty <= 0) return null;
  const prices = offers.filter((o) => o.price && o.price.currency === currency).map((o) => o.price!.amount);
  if (prices.length === 0) return null;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { low: round(Math.min(...prices) * qty), high: round(Math.max(...prices) * qty), currency };
}
