import { describe, expect, it } from "vitest";
import { matchingCodes } from "@/app/reference/search";

const CODES = [
  { code: "P0420", title: "catalytic converter efficiency below normal", description: "Catalyst System Efficiency Below Threshold (Bank 1)" },
  { code: "P0442", title: "small leak in the fuel vapor system", description: "Evaporative Emission System Leak Detected (small leak)" },
];

describe("matchingCodes", () => {
  const found = (query: string) => matchingCodes(CODES, query).map((entry) => entry.code);

  it("finds by code or by words, ignoring case", () => {
    expect(found("p0420")).toEqual(["P0420"]);
    expect(found("Vapor leak")).toEqual(["P0442"]);
    expect(found("  ")).toEqual(["P0420", "P0442"]);
  });

  it("returns nothing for a code that isn't listed", () => {
    expect(found("P9999")).toEqual([]);
  });
});
