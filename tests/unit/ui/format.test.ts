import { describe, expect, it } from "vitest";
import { odometerToKm } from "@/components/format";

describe("odometerToKm", () => {
  it("keeps kilometres and converts miles to whole kilometres", () => {
    expect(odometerToKm(145000, "km")).toBe(145000);
    expect(odometerToKm(100000, "mi")).toBe(160934);
  });
});
