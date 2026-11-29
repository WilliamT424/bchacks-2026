// @vitest-environment node
// Regression: when PartsResult.recommended is null (a valid state per PartsResultSchema) but
// alternatives holds valid offers, buildOrder must fall back to the first valid alternative
// instead of emitting an "Unpriced" line. Before the fix the offers array was
// [null, ...alternatives], so `offers[0] ?? offers[0] ?? null` resolved to null and the
// user was told to call the parts counter although a priced listing sat one slot over.
import { describe, expect, it } from "vitest";
import type { Diagnosis } from "@/lib/ai/schemas";
import { buildOrder, UNPRICED } from "@/lib/order/order";
import type { PartOffer, PartsResult } from "@/lib/parts/types";

// Minimal diagnosis, shaped like src/lib/ai/fixtures/diagnosis/cleared-jetta.json (P0420 / worn-cat / Bank 1).
const diagnosis: Diagnosis = {
  summaryForDealer: "Codes were cleared about 9 miles ago, and P0420 is still in permanent memory, so the catalyst efficiency fault was likely not repaired.",
  summaryForCustomer: "Your car's computer still remembers a problem with the part that cleans the exhaust.",
  findings: [
    {
      code: "P0420",
      kinds: ["permanent"],
      title: "Catalyst System Efficiency Below Threshold (Bank 1)",
      plainEnglish: "The catalytic converter cleans the exhaust. The car measured that it isn't cleaning as well as it should.",
      urgency: "monitor",
      driveable: "yes",
      causes: [
        {
          id: "worn-cat",
          title: "Worn catalytic converter",
          likelihood: "high",
          why: "Common on this engine above 100k miles, and the permanent code survived a recent memory reset.",
          confirmBy: ["Compare upstream and downstream O2 sensor activity with a scan tool at a steady 2500 rpm"],
          repair: "Replace catalytic converter (bank 1)",
          parts: [{ partType: "Catalytic converter", position: "Bank 1", qty: 1, oemPreferred: false, notes: "CARB-compliant unit required in CARB states" }],
          laborHours: { low: 1.5, high: 2.5 },
        },
      ],
      relatedCodes: ["P0430"],
    },
  ],
  generalNotes: ["Re-scan after a 50-mile mixed drive so the unfinished self-tests can complete."],
  disclaimer: "Based on read-only scan data. Confirm with a hands-on inspection before repairs.",
};

// The one valid alternative, shaped like the 2014 Jetta catalytic converter in
// src/lib/parts/fixtures/catalog.json (fixture data: FX- part number, example.com link).
const alternative: PartOffer = {
  title: "Direct-fit catalytic converter (fixture)",
  brand: "FixtureCat",
  partNumber: "FX-CAT-1418",
  kind: "aftermarket",
  price: { amount: 520, currency: "USD" },
  supplier: "AutoParts Store (fixture)",
  url: "https://example.com/fixture/cat-1418",
  retrievedAt: "2026-11-28T02:14:00Z",
  fitment: "confirmed",
  fitmentReason: "Fixture listing for 2014 Jetta 1.8T",
  source: "mock",
  verified: true,
  notes: ["Fixture note: check CARB compliance for CARB states"],
};

const parts: PartsResult[] = [
  {
    needKey: "P0420:worn-cat:catalytic-converter:Bank 1",
    findingCode: "P0420",
    causeId: "worn-cat",
    partIndex: 0,
    partType: {
      id: "catalytic-converter",
      name: "Catalytic converter",
      synonyms: ["cat"],
      searchKeywords: ["catalytic converter"],
      oemPreferredDefault: false,
      notes: [],
    },
    taxonomyMatch: true,
    position: "Bank 1",
    qty: 1,
    recommended: null,
    alternatives: [alternative],
    priceRange: { low: 520, high: 520, currency: "USD" },
    status: "partial",
    searchLinks: [],
    providerErrors: [],
    retrievedAt: "2026-11-28T02:14:00Z",
  },
];

describe("buildOrder with a null recommended offer", () => {
  it("falls back to the first valid alternative instead of marking the line unpriced", () => {
    const order = buildOrder({ diagnosis, parts, currency: "USD" });
    expect(order.unpricedCount).toBe(0);
    expect(order.lineCount).toBe(1);
    const [line] = order.groups[0].lines;
    expect(line.unitPrice).toBe(520);
    expect(line.supplier).toBe("AutoParts Store (fixture)");
    expect(line.supplier).not.toBe(UNPRICED);
    expect(line.extPrice).toBe(520 * 1); // price × qty
    expect(order.total).toBe(520);
  });
});