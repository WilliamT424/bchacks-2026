import { describe, expect, it } from "vitest";
import { fitmentBanner, orderToText, restored, withQty } from "@/app/appraisal/[id]/order/orderView";
import type { Order, OrderLine } from "@/lib/order/order";

const line = (over: Partial<OrderLine>): OrderLine => ({
  line: 1,
  needKey: "a",
  findingCode: "P0420",
  causeId: "c",
  partType: "Oxygen sensor",
  qty: 1,
  unitPrice: null,
  extPrice: null,
  currency: "USD",
  supplier: "Unpriced",
  verified: false,
  notes: [],
  ...over,
});

const order: Order = {
  currency: "USD",
  total: 40,
  lineCount: 2,
  unpricedCount: 1,
  groups: [
    {
      supplier: "Parts Shop",
      total: 40,
      lines: [line({ position: "downstream", qty: 2, unitPrice: 20, extPrice: 40, supplier: "Parts Shop", source: "mock" })],
    },
    { supplier: "Unpriced", total: 0, lines: [line({ line: 2, needKey: "b", partType: "Gasket" })] },
  ],
};

describe("orderView", () => {
  it("writes the order as text with the VIN, the totals and the demo label", () => {
    const text = orderToText(order, "TESTVIN123", "2014 Volkswagen Jetta");
    expect(text).toContain("VIN: TESTVIN123");
    expect(text).toContain("DEMO DATA");
    expect(text).toContain("1. Oxygen sensor · downstream × 2 (P0420): $20.00 each = $40.00");
    expect(text).toContain("2. Gasket × 1 (P0420): no price");
    expect(text).toContain("Total of priced parts: $40.00 USD");
    expect(text).toContain("Parts without a price: 1");
  });

  it("says when the VIN was not read", () => {
    expect(fitmentBanner(null)).toContain("VIN was not read");
    expect(fitmentBanner("ABC")).toBe("Verify fitment with VIN ABC before ordering.");
  });

  it("removes and puts back a line without losing the chosen offer", () => {
    const removed = withQty({ a: { offerIndex: 1 } }, "a", 0);
    expect(removed).toEqual({ a: { offerIndex: 1, qty: 0 } });
    expect(restored(removed, "a")).toEqual({ a: { offerIndex: 1 } });
    expect(restored(withQty({}, "b", 0), "b")).toEqual({});
  });

  it("keeps quantities within what the server accepts", () => {
    expect(withQty({}, "a", 120)).toEqual({ a: { qty: 99 } });
  });
});
