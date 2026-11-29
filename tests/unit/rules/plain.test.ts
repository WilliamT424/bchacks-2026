// @vitest-environment node
// Every code in the knowledge base gets a specific plain-English name, not the "a fault in ..." fallback
// (issue #27). plain.ts doesn't load kb/dtc.json, so this test keeps the two in step.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { plainForCode } from "@/lib/rules/plain";

const kb = JSON.parse(fs.readFileSync(path.join(process.cwd(), "kb/dtc.json"), "utf8")) as {
  codes: { code: string }[];
};

describe("plainForCode", () => {
  it.each(kb.codes.map((c) => c.code))("%s has a specific name", (code) => {
    const { title, area } = plainForCode(code);
    expect(title).not.toMatch(/^a fault in /);
    expect(title.length).toBeGreaterThan(0);
    expect(area.length).toBeGreaterThan(0);
  });

  it("normalizes case and whitespace", () => {
    expect(plainForCode(" p0420 ")).toEqual(plainForCode("P0420"));
  });

  it("still falls back to the code group for unknown codes", () => {
    expect(plainForCode("P0299").title).toBe("a fault in the fuel and air mixture");
    expect(plainForCode("B1234").title).toBe("a fault in the body electronics");
  });
});
