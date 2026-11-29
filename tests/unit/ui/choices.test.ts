import { describe, expect, it } from "vitest";
import { missingNeedKeys, toggleCause } from "@/app/appraisal/[id]/estimate/choices";
import type { Diagnosis } from "@/lib/ai/schemas";
import type { PartsResult } from "@/lib/parts/types";

describe("toggleCause", () => {
  it("adds and removes a cause", () => {
    const both = toggleCause(["P0420:cat"], "P0420", "sensor");
    expect(both).toEqual(["P0420:cat", "P0420:sensor"]);
    expect(toggleCause(both, "P0420", "cat")).toEqual(["P0420:sensor"]);
  });

  it("keeps the last cause of a finding, whatever else is selected", () => {
    const selected = ["P0420:cat", "P0300:plugs"];
    expect(toggleCause(selected, "P0420", "cat")).toBe(selected);
  });
});

describe("missingNeedKeys", () => {
  const cause = (id: string) => ({ id, likelihood: "low", parts: [{ partType: "oxygen sensor", qty: 1, oemPreferred: false }] });
  const diagnosis = { findings: [{ code: "P0420", causes: [cause("a"), cause("b")] }] } as unknown as Diagnosis;

  it("lists only selected causes' parts that have no result yet", () => {
    const [first] = missingNeedKeys(diagnosis, ["P0420:a"], []);
    expect(first).toMatch(/^P0420:a:/);
    expect(missingNeedKeys(diagnosis, ["P0420:a"], [{ needKey: first } as PartsResult])).toEqual([]);
  });
});
