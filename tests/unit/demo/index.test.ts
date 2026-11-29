// @vitest-environment node
// Unit tests for the demo scenario helpers (PLAN.md §9.2, §20): listDemoScenarios, getDemoScenario
// and demoScanAt — the shape of the seven scenarios, the lookup failure paths (empty, unknown and
// wrong-case ids), and the deep-copy guarantee that keeps a fresh demoScanAt from mutating the
// shared scenario objects the demo flow and API routes depend on.

import { describe, expect, it } from "vitest";
import { DEMO_NOTICE, DEMO_SCENARIO_IDS, demoScanAt, getDemoScenario, listDemoScenarios } from "@/lib/demo";

describe("listDemoScenarios", () => {
  const scenarios = listDemoScenarios();

  it("returns an array of length 7", () => {
    expect(Array.isArray(scenarios)).toBe(true);
    expect(scenarios).toHaveLength(7);
  });

  it("every id is a member of DEMO_SCENARIO_IDS, and the sets are equal", () => {
    for (const s of scenarios) expect(DEMO_SCENARIO_IDS, `unexpected id ${s.id}`).toContain(s.id);
    expect(scenarios.map((s) => s.id).sort()).toEqual([...DEMO_SCENARIO_IDS].sort());
  });

  it("has exactly one hero, and it is cleared-jetta", () => {
    const heroes = scenarios.filter((s) => s.hero === true);
    expect(heroes).toHaveLength(1);
    expect(heroes[0]?.id).toBe("cleared-jetta");
  });

  it("failed-scan has no scan but a failure; every other scenario has a scan but no failure", () => {
    const failed = scenarios.find((s) => s.id === "failed-scan");
    expect(failed).toBeDefined();
    expect(failed?.scan).toBeNull();
    expect(failed?.failure).not.toBeNull();
    for (const s of scenarios) {
      if (s.id === "failed-scan") continue;
      expect(s.scan, `${s.id}: scan`).not.toBeNull();
      expect(s.failure, `${s.id}: failure`).toBeNull();
    }
  });

  it("every scenario has a non-empty title, description, vehicleLabel, and userOdometerKm > 0", () => {
    for (const s of scenarios) {
      expect(s.title.length, `${s.id}: title`).toBeGreaterThan(0);
      expect(s.description.length, `${s.id}: description`).toBeGreaterThan(0);
      expect(s.vehicleLabel.length, `${s.id}: vehicleLabel`).toBeGreaterThan(0);
      expect(s.userOdometerKm, `${s.id}: userOdometerKm`).toBeGreaterThan(0);
    }
  });

  it("DEMO_NOTICE is a non-empty notice string", () => {
    expect(typeof DEMO_NOTICE).toBe("string");
    expect(DEMO_NOTICE.length).toBeGreaterThan(0);
  });
});

describe("getDemoScenario", () => {
  it.each(DEMO_SCENARIO_IDS)("returns the scenario for %s", (id) => {
    expect(getDemoScenario(id)?.id).toBe(id);
  });

  it("returns null for an empty id", () => {
    expect(getDemoScenario("")).toBeNull();
  });

  it("returns null for an unknown id", () => {
    expect(getDemoScenario("nonexistent-id")).toBeNull();
  });

  it("is case-sensitive: CLEARED-JETTA is not a valid id", () => {
    expect(getDemoScenario("CLEARED-JETTA")).toBeNull();
  });
});

describe("demoScanAt", () => {
  const fixed = new Date("2025-01-15T10:00:00Z");

  it("stamps finishedAt with the given date, and startedAt from durationMs (clean-civic)", () => {
    const scenario = getDemoScenario("clean-civic")!;
    const result = demoScanAt(scenario, fixed);
    expect(result).not.toBeNull();
    expect(result!.finishedAt).toBe(fixed.toISOString());
    expect(result!.startedAt).toBe(new Date(fixed.getTime() - result!.durationMs).toISOString());
  });

  it("returns a deep copy: mutating the result leaves the scenario untouched", () => {
    const scenario = getDemoScenario("clean-civic")!;
    const originalFinishedAt = scenario.scan?.finishedAt;
    const result = demoScanAt(scenario, fixed)!;
    result.finishedAt = "mutated";
    expect(scenario.scan?.finishedAt).toBe(originalFinishedAt);
  });

  it("returns null for failed-scan, which has no scan", () => {
    expect(demoScanAt(getDemoScenario("failed-scan")!)).toBeNull();
  });

  it("defaults to now when no date is given, and the result is a valid ISO-8601 timestamp", () => {
    const scenario = getDemoScenario("clean-civic")!;
    const result = demoScanAt(scenario);
    expect(result).not.toBeNull();
    expect(Number.isNaN(Date.parse(result!.finishedAt)), result!.finishedAt).toBe(false);
  });
});
