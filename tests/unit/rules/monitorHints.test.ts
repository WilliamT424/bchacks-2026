// Protects the self-test hints (issue #49): every monitor has a hint, unfinished ones in a scan get one,
// and the note says it is general guidance with cited sources.
import { describe, expect, it } from "vitest";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { drivingGuidance, DRIVE_CYCLE, MONITOR_HINT_NOTE, MONITOR_HINT_SOURCES, monitorHint, monitorHintsForScan } from "@/lib/rules/monitorHints";
import { MONITOR_NAMES } from "@/lib/scan/types";
import { heroScan } from "../../helpers/fixtures";

describe("monitor hints", () => {
  it.each([...MONITOR_NAMES])("%s has a hint", (name) => {
    const h = monitorHint(name);
    expect(h.label.length).toBeGreaterThan(2);
    expect(h.hint.length).toBeGreaterThan(20);
    expect(h.hint).not.toMatch(new RegExp(`\b(${BANNED_WORDS.join("|")})\b`, "i"));
  });

  it("gives a hint for each unfinished self-test in the hero scan, and none for finished ones", () => {
    const incomplete = Object.entries(heroScan.monitors).filter(([, s]) => s?.state === "incomplete").map(([n]) => n);
    expect(incomplete.length).toBeGreaterThan(0);
    expect(monitorHintsForScan(heroScan).map((h) => h.monitor)).toEqual(incomplete);
    expect(monitorHintsForScan({ monitors: { catalyst: { state: "complete", continuous: false } } })).toEqual([]);
  });

  it("says it is general guidance and cites public sources", () => {
    expect(MONITOR_HINT_NOTE).toMatch(/General guidance/);
    expect(MONITOR_HINT_SOURCES.length).toBeGreaterThan(0);
    for (const s of MONITOR_HINT_SOURCES) expect(s.url).toMatch(/^https:\/\/.*\.gov\//);
  });
});

describe("driving guidance", () => {
  const car = { year: 2014, make: "Volkswagen", model: "Jetta" };

  it("is general, names the vehicle it has no specific data for, and cites sources", () => {
    const g = drivingGuidance(heroScan, car)!;
    expect(g.status).toBe("guidance");
    expect(g.scope).toBe("general");
    expect(g.vehicleNote).toContain("No drive cycle specific to the 2014 Volkswagen Jetta");
    expect(g.hints.length).toBeGreaterThan(0);
    expect(g.sources.length).toBeGreaterThan(0);
    expect(g.tipsNote).toMatch(/general guidance/);
  });

  it("promises no distance or time", () => {
    const words = `${MONITOR_HINT_NOTE} ${DRIVE_CYCLE}`;
    expect(words).toContain("no distance or time is guaranteed");
    expect(words).not.toMatch(/\d+\s*(km|miles?|mi|minutes?|hours?|days?)\b|\bwill (finish|complete)/i);
  });

  it("says nothing vehicle-specific when the vehicle is missing", () => {
    expect(drivingGuidance(heroScan, null)!.vehicleNote).toContain("isn't identified");
  });

  it("is unknown, with no tips, when the car reports no supported self-test", () => {
    for (const monitors of [{}, { evap: { state: "unsupported" as const, continuous: false } }]) {
      expect(drivingGuidance({ monitors }, car)).toMatchObject({ status: "unknown", hints: [] });
    }
  });

  it("is nothing when every supported self-test has finished", () => {
    expect(drivingGuidance({ monitors: { catalyst: { state: "complete", continuous: false } } }, car)).toBeNull();
  });
});
