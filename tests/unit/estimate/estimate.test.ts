// Protects the recon estimate and trade-in math (PLAN.md §15), including the §15.4 worked example.

import { describe, expect, it } from "vitest";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import type { Diagnosis } from "@/lib/ai/schemas";
import { computeEstimate, defaultSelectedCauses, type EstimatePart, type EstimateSettings } from "@/lib/estimate/estimate";

const hero = heroFixture as Diagnosis;
const usd = (amount: number) => ({ price: { amount, currency: "USD" } });

// §15.4 fixture prices: aftermarket cat $520 (recommended), OEM cat $1,450, downstream O2 $95.
const heroParts: EstimatePart[] = [
  {
    needKey: "P0420:worn-cat:catalytic-converter:Bank 1",
    findingCode: "P0420",
    causeId: "worn-cat",
    partIndex: 0,
    qty: 1,
    partType: { name: "Catalytic converter", laborDefault: { low: 1.5, high: 2.5 } },
    recommended: usd(520),
    alternatives: [usd(1450)],
  },
  {
    needKey: "P0420:o2-downstream:o2-sensor-downstream:Bank 1 Sensor 2",
    findingCode: "P0420",
    causeId: "o2-downstream",
    partIndex: 0,
    qty: 1,
    partType: { name: "Downstream oxygen sensor", laborDefault: { low: 0.4, high: 1.0 } },
    recommended: usd(95),
    alternatives: [],
  },
];

const settings: EstimateSettings = {
  laborRate: 150,
  currency: "USD",
  shopSuppliesPct: 5,
  diagHoursPerUnconfirmed: 0.5,
  uncertaintyReserve: 300,
  applyReserve: true,
};

describe("§15.4 worked example (hero scenario)", () => {
  const estimate = computeEstimate({ diagnosis: hero, parts: heroParts, settings, baseValue: 9000 });

  it("matches every line", () => {
    const byKind = Object.fromEntries(estimate.lines.map((l) => [l.kind, l]));
    expect(byKind.parts).toMatchObject({ low: 95, expected: 520, high: 1450 });
    expect(byKind.labor).toMatchObject({ low: 75, expected: 300, high: 375 });
    expect(byKind.supplies).toMatchObject({ low: 3.75, expected: 15, high: 18.75 });
    expect(byKind.reserve).toMatchObject({ low: 300, expected: 300, high: 300 });
    expect(byKind.diag).toBeUndefined(); // top cause is "high"
  });

  it("totals low 473.75, expected 1,135.00, high 2,143.75", () => {
    expect(estimate.totals).toEqual({ low: 473.75, expected: 1135, high: 2143.75 });
    expect(estimate.currency).toBe("USD");
    expect(estimate.laborRate).toBe(150);
  });

  it("suggests base − expected with the 3 biggest deductions in plain words", () => {
    expect(estimate.tradeIn).toEqual({
      base: 9000,
      suggested: 7865,
      deduction: 1135,
      explanation: [
        "P0420 repair (worn catalytic converter): about $820",
        "Reserve for self-tests that haven't finished yet: about $300",
        "Shop supplies: about $15",
      ],
    });
  });
});

describe("selection and overrides", () => {
  it("defaults to the top cause of each finding", () => {
    expect(defaultSelectedCauses(hero)).toEqual(["P0420:worn-cat"]);
  });

  it("sums several selected causes and keeps low ≤ expected ≤ high", () => {
    const e = computeEstimate({ diagnosis: hero, parts: heroParts, settings, selectedCauses: ["P0420:worn-cat", "P0420:o2-downstream"] });
    const parts = e.lines.find((l) => l.kind === "parts")!;
    expect(parts.expected).toBe(615);
    expect(e.totals.low).toBeLessThanOrEqual(e.totals.expected);
    expect(e.totals.expected).toBeLessThanOrEqual(e.totals.high);
  });

  it("uses the chosen offer and quantity", () => {
    const e = computeEstimate({
      diagnosis: hero,
      parts: heroParts,
      settings,
      overrides: { "P0420:worn-cat:catalytic-converter:Bank 1": { offerIndex: 1, qty: 2 } },
    });
    expect(e.lines.find((l) => l.kind === "parts")!.expected).toBe(2900);
  });
});

describe("edge cases", () => {
  it("is empty for zero findings without a reserve, and the reserve alone with one", () => {
    const clean: Diagnosis = { ...hero, findings: [] };
    expect(computeEstimate({ diagnosis: clean, parts: [], settings: { ...settings, applyReserve: false } })).toEqual({
      currency: "USD",
      laborRate: 150,
      lines: [],
      totals: { low: 0, expected: 0, high: 0 },
    });
    expect(computeEstimate({ diagnosis: clean, parts: [], settings }).totals).toEqual({ low: 300, expected: 300, high: 300 });
  });

  it("flags missing prices and leaves them out of the sum", () => {
    const e = computeEstimate({ diagnosis: hero, parts: [], settings: { ...settings, applyReserve: false } });
    const parts = e.lines.find((l) => l.kind === "parts")!;
    expect(parts.expected).toBe(0);
    expect(parts.note).toContain("Parts price unknown: Catalytic converter");
    expect(e.lines.find((l) => l.kind === "labor")!.expected).toBe(300);
  });

  it("adds diagnostic time when the top cause isn't high, and uses part labor defaults when labor is unknown", () => {
    const kbStyle: Diagnosis = structuredClone(hero);
    kbStyle.findings[0].causes = kbStyle.findings[0].causes.map((c) => ({ ...c, likelihood: "medium", laborHours: { low: 0, high: 0 } }));
    const e = computeEstimate({ diagnosis: kbStyle, parts: heroParts, settings: { ...settings, applyReserve: false } });
    expect(e.lines.find((l) => l.kind === "diag")).toMatchObject({ low: 75, expected: 75, high: 75 });
    expect(e.lines.find((l) => l.kind === "labor")!.expected).toBe(300); // cat default 1.5–2.5 h
  });

  it("never suggests an offer below zero", () => {
    const e = computeEstimate({ diagnosis: hero, parts: heroParts, settings, baseValue: 500 });
    expect(e.tradeIn).toMatchObject({ base: 500, suggested: 0, deduction: 500 });
  });

  it("omits trade-in math without a base value", () => {
    expect(computeEstimate({ diagnosis: hero, parts: heroParts, settings }).tradeIn).toBeUndefined();
  });

  it("formats deductions in the configured currency", () => {
    const eur = heroParts.map((p) => ({
      ...p,
      recommended: p.recommended && { price: { amount: p.recommended.price!.amount, currency: "EUR" } },
      alternatives: p.alternatives.map((a) => ({ price: { amount: a.price!.amount, currency: "EUR" } })),
    }));
    const e = computeEstimate({ diagnosis: hero, parts: eur, settings: { ...settings, currency: "EUR" }, baseValue: 9000 });
    expect(e.tradeIn?.explanation[0]).toBe("P0420 repair (worn catalytic converter): about €820");
  });

  it("falls back to an estimated base value, and an entered value wins over it (issue #17)", () => {
    const valueEstimate = { base: 8000, low: 6800, high: 9200, currency: "USD", explanation: ["2014 VW Jetta, mainstream car", "12 years old, keeps 30%", "x", "y"] };
    const e = computeEstimate({ diagnosis: hero, parts: heroParts, settings, valueEstimate });
    expect(e.tradeIn).toMatchObject({ base: 8000, baseSource: "estimated", baseRange: { low: 6800, high: 9200 } });
    expect(e.tradeIn!.suggested).toBe(8000 - e.totals.expected);
    expect(e.tradeIn!.explanation[0]).toContain("rough estimate");
    const entered = computeEstimate({ diagnosis: hero, parts: heroParts, settings, baseValue: 9000, valueEstimate });
    expect(entered.tradeIn?.base).toBe(9000);
    expect(entered.tradeIn?.baseSource).toBeUndefined();
  });

  it("counts manual lines in the totals and the offer, without shop supplies (issue #50)", () => {
    const plain = computeEstimate({ diagnosis: hero, parts: heroParts, settings, baseValue: 9000 });
    const manualLines = [{ label: "Two front tires", amount: 400 }, { label: "Windshield chip repair", amount: 89.5 }];
    const e = computeEstimate({ diagnosis: hero, parts: heroParts, settings, baseValue: 9000, manualLines });
    const manual = e.lines.filter((l) => l.kind === "manual");
    expect(manual).toEqual([
      { findingCode: "manual-1", label: "Two front tires", kind: "manual", low: 400, expected: 400, high: 400, note: "Added by the appraiser" },
      { findingCode: "manual-2", label: "Windshield chip repair", kind: "manual", low: 89.5, expected: 89.5, high: 89.5, note: "Added by the appraiser" },
    ]);
    expect(e.totals.expected).toBe(plain.totals.expected + 489.5);
    expect(e.totals.low).toBe(plain.totals.low + 489.5);
    expect(e.lines.find((l) => l.kind === "supplies")).toEqual(plain.lines.find((l) => l.kind === "supplies"));
    expect(e.tradeIn!.suggested).toBe(plain.tradeIn!.suggested - 489.5);
    expect(e.tradeIn!.explanation).toContain("Two front tires: about $400");
  });

  it("gives a car with no fault codes a total and an offer from manual lines alone", () => {
    const clean = { ...hero, findings: [] };
    const e = computeEstimate({ diagnosis: clean, parts: [], settings: { ...settings, applyReserve: false }, baseValue: 9000, manualLines: [{ label: "Four tires", amount: 800 }] });
    expect(e.totals).toEqual({ low: 800, expected: 800, high: 800 });
    expect(e.tradeIn).toMatchObject({ base: 9000, suggested: 8200, deduction: 800, explanation: ["Four tires: about $800"] });
  });
});
