// Protects the plain-English code names (issue #27): every knowledge-base code gets a specific name,
// never the generic "a fault in ..." fallback, and names describe the symptom, not a cause.
import { describe, expect, it } from "vitest";
import kb from "../../../kb/dtc.json";
import { plainForCode, plainTitles } from "@/lib/rules/plain";

describe("plainForCode", () => {
  it.each(kb.codes.map((c) => c.code))("%s has a specific name", (code) => {
    const { title, area } = plainForCode(code);
    expect(title).not.toMatch(/^a fault in/);
    expect(title.length).toBeGreaterThan(5);
    expect(area.length).toBeGreaterThan(5);
  });

  it("never names a part as the cause", () => {
    for (const { code } of kb.codes) expect(plainForCode(code).title).not.toMatch(/\b(replace|bad|failed|broken|worn)\b/i);
  });

  it("still names cylinder misfires and falls back by code group", () => {
    expect(plainForCode("p0304").title).toBe("misfire in cylinder 4");
    expect(plainForCode("P0299").title).toBe("a fault in the fuel and air mixture");
    expect(plainForCode("U0200").area).toBe("the communication network between the car's computers");
  });

  it("joins unique names", () => {
    expect(plainTitles(["P0172", "P0172", "P0563"])).toBe("engine running rich, bank 1 (too much fuel or too little air); system voltage high");
  });
});
