import { describe, expect, it } from "vitest";
import { REGION_GROUPS, regionDefault } from "@/components/regions";

const values = REGION_GROUPS.flatMap((g) => g.regions.map((r) => r.value));

describe("regions (#31)", () => {
  it("lists every province, territory and state once, as codes the API accepts", () => {
    // 13 provinces and territories, 50 states and DC, plus one "any" entry per country.
    expect(values).toHaveLength(13 + 51 + 2);
    expect(new Set(values).size).toBe(values.length);
    for (const value of values) expect(value).toMatch(/^(CA|US)(-[A-Z]{2})?$/);
    expect(values).toEqual(expect.arrayContaining(["CA-BC", "US-CA", "US-CO", "US-ME", "US-NY"]));
  });

  it("preselects the REGION setting, whatever its case", () => {
    expect(regionDefault("US")).toEqual({ value: "US", custom: false });
    expect(regionDefault(" ca-bc ")).toEqual({ value: "CA-BC", custom: false });
  });

  it("keeps a setting that isn't in the list", () => {
    expect(regionDefault("GB")).toEqual({ value: "GB", custom: true });
  });
});
