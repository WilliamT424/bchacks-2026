// Re-deriving scan facts from the raw adapter log (issue #47): the hero transcript matches its scan, a full
// mock scan's log fits in the 300 kept lines and matches, an edited value is caught, and a missing or
// truncated log is never counted as a mismatch.
import { describe, expect, it } from "vitest";
import { getDemoScenario } from "@/lib/demo";
import { MockTransport } from "@/lib/obd/transports/mock";
import { checkRawLog, splitTranscript } from "@/lib/report/rawLogCheck";
import { runScan } from "@/lib/scan/orchestrator";
import type { ScanResult } from "@/lib/scan/types";
import { getScenario, SCENARIOS } from "@/lib/sim/scenarios";

const hero = getDemoScenario("cleared-jetta")!.scan!;

function seeded(seed = 42) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

describe("checkRawLog", () => {
  it("the hero transcript matches every field it covers", () => {
    const c = checkRawLog(hero);
    expect(c.status).toBe("consistent");
    expect(c.checked).toEqual(
      expect.arrayContaining(["vin", "mil.on", "dtcs.permanent", "sinceCleared.distanceKm", "sinceCleared.warmups", "withMil.distanceKm"]),
    );
  });

  it.each(SCENARIOS.filter((s) => s.id !== "no-connect").map((s) => [s.id]))("a full mock scan of %s fits in the log and matches", async (id) => {
    const scenario = getScenario(id)!;
    const transport = new MockTransport(scenario, { latencyMs: [0, 1], random: seeded() });
    let result: ScanResult;
    try {
      result = await runScan({ transport, userOdometerKm: scenario.vehicle.userOdometerKm, scenarioId: id });
    } catch {
      return; // scenarios that fail at connect have no result to check
    }
    expect(result.rawLog!.length).toBeLessThan(300);
    const c = checkRawLog(result);
    expect(c.mismatches).toEqual([]);
    if (result.complete) expect(c.checked).toContain("dtcs.stored");
  });

  it("catches a value edited after decoding", () => {
    const edited: ScanResult = { ...hero, dtcs: [], sinceCleared: { ...hero.sinceCleared, distanceKm: 4000 } };
    const c = checkRawLog(edited);
    expect(c.status).toBe("mismatch");
    expect(c.mismatches).toEqual([
      { field: "dtcs.permanent", scan: "none", log: "P0420" },
      { field: "sinceCleared.distanceKm", scan: "4000", log: "15" },
    ]);
    expect(c.message).toMatch(/Scan the car again/);
  });

  it("catches a changed VIN", () => {
    const c = checkRawLog({ ...hero, vin: { value: "1HGCM82633A004352", source: "obd", checkDigitValid: true } });
    expect(c.mismatches.map((m) => m.field)).toEqual(["vin"]);
  });

  it("doesn't count what isn't in the log", () => {
    expect(checkRawLog({ ...hero, rawLog: undefined }).status).toBe("no_log");
    // Only the tail of the transcript, after the codes were read: nothing earlier is compared.
    const tail = hero.rawLog!.slice(hero.rawLog!.indexOf(">0121"));
    const c = checkRawLog({ ...hero, rawLog: tail, dtcs: [] });
    expect(c.status).toBe("consistent");
    expect(c.checked).not.toContain("dtcs.permanent");
  });

  it("splits commands from their reply lines", () => {
    expect(splitTranscript([">0100", "SEARCHING...", "7E8 06 41 00 BE 3F A8 13", ">03", "7E8 02 43 00"])).toEqual([
      { command: "0100", reply: "SEARCHING...\n7E8 06 41 00 BE 3F A8 13" },
      { command: "03", reply: "7E8 02 43 00" },
    ]);
  });
});
