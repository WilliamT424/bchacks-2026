import { describe, it, expect } from "vitest";

describe("money", () => {
  it("converts dollars to cents and back", async () => {
    const mod = await import("../../src/lib/money");
    expect(mod.toCents(150)).toBe(15000);
    expect(mod.fromCents(15000)).toBe(150);
  });

  it("formats currency with Intl.NumberFormat", async () => {
    const mod = await import("../../src/lib/money");
    expect(mod.formatMoney(150)).toBe("$150.00");
    expect(mod.formatMoney(1234.56)).toBe("$1,234.56");
  });

  it("computes the worked example from PLAN.md §15.4", async () => {
    const mod = await import("../../src/lib/money");

    // Expected (cat, aftermarket): parts $520 + labor 2.0h × $150 = $820
    const expectedParts = mod.toCents(520);
    const expectedLabor = mod.multiplyCents(mod.toCents(150), 2.0);
    const expectedSubtotal = mod.addCents(expectedParts, expectedLabor);
    expect(mod.fromCents(expectedSubtotal)).toBe(820);

    // Low (O2 sensor): $95 + 0.5h × $150 = $170
    const lowParts = mod.toCents(95);
    const lowLabor = mod.multiplyCents(mod.toCents(150), 0.5);
    const lowSubtotal = mod.addCents(lowParts, lowLabor);
    expect(mod.fromCents(lowSubtotal)).toBe(170);

    // High (OEM cat): $1,450 + 2.5h × $150 = $1,825
    const highParts = mod.toCents(1450);
    const highLabor = mod.multiplyCents(mod.toCents(150), 2.5);
    const highSubtotal = mod.addCents(highParts, highLabor);
    expect(mod.fromCents(highSubtotal)).toBe(1825);

    // Supplies: 5% of labor
    const lowSupplies = mod.multiplyCents(lowLabor, 0.05);
    const expectedSupplies = mod.multiplyCents(expectedLabor, 0.05);
    const highSupplies = mod.multiplyCents(highLabor, 0.05);

    // Reserve: +$300 (all three)
    const reserve = mod.toCents(300);

    // Totals
    const lowTotal = mod.addCents(mod.addCents(lowSubtotal, lowSupplies), reserve);
    const expectedTotal = mod.addCents(mod.addCents(expectedSubtotal, expectedSupplies), reserve);
    const highTotal = mod.addCents(mod.addCents(highSubtotal, highSupplies), reserve);

    expect(mod.fromCents(lowTotal)).toBe(473.75);
    expect(mod.fromCents(expectedTotal)).toBe(1135.0);
    expect(mod.fromCents(highTotal)).toBe(2143.75);

    // Verify formatting
    expect(mod.formatMoney(mod.fromCents(lowTotal))).toBe("$473.75");
    expect(mod.formatMoney(mod.fromCents(expectedTotal))).toBe("$1,135.00");
    expect(mod.formatMoney(mod.fromCents(highTotal))).toBe("$2,143.75");
  });

  it("handles integer arithmetic without floating point errors", async () => {
    const mod = await import("../../src/lib/money");
    // Classic FP error: 0.1 + 0.2 ≠ 0.3 in floats
    expect(mod.addCents(mod.toCents(0.1), mod.toCents(0.2))).toBe(mod.toCents(0.3));
  });
});