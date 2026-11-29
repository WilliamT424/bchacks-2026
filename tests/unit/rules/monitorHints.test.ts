// Protects the self-test hints (issue #49): every monitor has a hint, unfinished ones in a scan get one,
// and the note says it is general guidance with cited sources.
import { describe, expect, it } from "vitest";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { MONITOR_HINT_NOTE, MONITOR_HINT_SOURCES, monitorHint, monitorHintsForScan } from "@/lib/rules/monitorHints";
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
