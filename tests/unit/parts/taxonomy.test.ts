// Protects part-type normalization (PLAN.md §14.3): synonyms resolve to the right taxonomy id.

import { describe, expect, it } from "vitest";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import type { Diagnosis } from "@/lib/ai/schemas";
import { defaultNeeds, listNeeds } from "@/lib/parts/needs";
import { normalizePartType, taxonomyEntries } from "@/lib/parts/taxonomy";

describe("kb/part-taxonomy.json", () => {
  it("has at least 40 unique types with keywords and labor defaults", () => {
    const types = taxonomyEntries();
    expect(types.length).toBeGreaterThanOrEqual(40);
    expect(new Set(types.map((t) => t.id)).size).toBe(types.length);
    for (const t of types) {
      expect(t.laborDefault, t.id).toBeDefined();
      if (!t.pseudo) expect(t.searchKeywords.length, t.id).toBeGreaterThan(0);
    }
  });
});

describe("normalizePartType", () => {
  it.each([
    ["Catalytic converter", undefined, "catalytic-converter"],
    ["Downstream oxygen sensor", "Bank 1 Sensor 2", "o2-sensor-downstream"],
    ["rear O2 sensor", undefined, "o2-sensor-downstream"],
    ["Oxygen sensor", "Bank 1 Sensor 2", "o2-sensor-downstream"],
    ["O2 sensor", "Bank 1 Sensor 1", "o2-sensor-upstream"],
    ["Gas cap", undefined, "fuel-cap"],
    ["Ignition coils", "Cylinder 1", "ignition-coil"],
    ["Spark plugs", undefined, "spark-plug-set"],
    ["MAF sensor", undefined, "maf-sensor"],
    ["Intake/PCV hose", undefined, "vacuum-hose"],
    ["Canister purge solenoid", undefined, "evap-purge-valve"],
    ["Rear catalytic converter", undefined, "catalytic-converter-rear"],
    ["Wiring/connector", undefined, "wiring-repair"],
  ])("%s (%s) → %s", (partType, position, id) => {
    const { entry, taxonomyMatch } = normalizePartType(partType, position);
    expect(entry.id).toBe(id);
    expect(taxonomyMatch).toBe(true);
  });

  it("falls back to 'other' for unknown types", () => {
    expect(normalizePartType("Flux capacitor")).toEqual({
      entry: { id: "other", name: "Flux capacitor", synonyms: [], searchKeywords: ["Flux capacitor"], oemPreferredDefault: false, notes: [] },
      taxonomyMatch: false,
    });
  });
});

describe("needs", () => {
  const hero = heroFixture as Diagnosis;

  it("lists every need with its §14.8 key", () => {
    expect(listNeeds(hero).map((n) => n.needKey)).toEqual([
      "P0420:worn-cat:catalytic-converter:Bank 1",
      "P0420:o2-downstream:o2-sensor-downstream:Bank 1 Sensor 2",
      "P0420:exhaust-leak:exhaust-gasket:",
    ]);
  });

  it("searches only high/medium causes, first 2 per finding, capped", () => {
    expect(defaultNeeds(listNeeds(hero), 8).map((n) => n.causeId)).toEqual(["worn-cat", "o2-downstream"]);
    expect(defaultNeeds(listNeeds(hero), 1)).toHaveLength(1);
  });

  it("skips labor-only part types", () => {
    const d = structuredClone(hero);
    d.findings[0].causes[0].parts = [{ partType: "Wiring repair", qty: 1, oemPreferred: false }];
    expect(listNeeds(d).map((n) => n.causeId)).not.toContain("worn-cat");
  });
});
