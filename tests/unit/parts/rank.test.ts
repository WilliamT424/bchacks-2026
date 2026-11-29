// Guards priceRangeFor against non-positive or non-finite qty (PLAN.md §14.7).

import { describe, expect, it } from "vitest";
import { priceRangeFor } from "@/lib/parts/rank";
import type { PartOffer } from "@/lib/parts/types";

function offer(o: Partial<PartOffer>): PartOffer {
  return {
    title: "Part",
    kind: "aftermarket",
    supplier: "shop.example",
    retrievedAt: "2026-11-28T00:00:00Z",
    fitment: "likely",
    fitmentReason: "listed",
    source: "claude-web",
    verified: false,
    ...o,
  };
}

describe("priceRangeFor", () => {
  const offers = [
    offer({ title: "Low", price: { amount: 32, currency: "USD" } }),
    offer({ title: "High", price: { amount: 68.5, currency: "USD" } }),
  ];

  it("returns min..max unit price × qty in the requested currency", () => {
    expect(priceRangeFor(offers, 2, "USD")).toEqual({ low: 64, high: 137, currency: "USD" });
  });

  it("returns null for qty = 0 instead of implying the part is free", () => {
    expect(priceRangeFor(offers, 0, "USD")).toBeNull();
  });

  it("returns null for a negative qty instead of negative prices", () => {
    expect(priceRangeFor(offers, -3, "USD")).toBeNull();
  });

  it("returns null for a non-finite qty", () => {
    expect(priceRangeFor(offers, NaN, "USD")).toBeNull();
  });
});
