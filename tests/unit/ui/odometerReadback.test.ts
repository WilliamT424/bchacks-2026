// Protects issue #105: the typed odometer is read back with separators, with a hint only when very high.
import { describe, expect, it } from "vitest";
import { odometerReadback } from "@/components/odometerReadback";

describe("odometerReadback", () => {
  it("adds thousands separators and the unit", () => {
    expect(odometerReadback("145000", "km")).toEqual({ text: "145,000 km", high: false });
  });

  it("flags only very high readings", () => {
    expect(odometerReadback("1450000", "km")?.high).toBe(true);
    expect(odometerReadback("320000", "mi")?.high).toBe(true);
    expect(odometerReadback("320000", "km")?.high).toBe(false);
  });

  it("says nothing for an empty or zero field", () => {
    expect(odometerReadback("", "km")).toBeNull();
    expect(odometerReadback("0", "mi")).toBeNull();
  });
});
