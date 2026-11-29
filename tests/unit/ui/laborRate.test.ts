import { describe, expect, it } from "vitest";
import { parseLaborRate } from "@/app/appraisal/[id]/estimate/laborRateInput";

describe("parseLaborRate", () => {
  it("accepts whole and decimal rates, with a comma or a point", () => {
    expect(parseLaborRate(" 165 ")).toBe(165);
    expect(parseLaborRate("142.50")).toBe(142.5);
    expect(parseLaborRate("142,5")).toBe(142.5);
    expect(parseLaborRate("1000")).toBe(1000);
  });

  it.each(["", "0", "-5", "1001", "12a", "1e3", "1.234"])("rejects %j", (text) => {
    expect(parseLaborRate(text)).toBeNull();
  });
});
