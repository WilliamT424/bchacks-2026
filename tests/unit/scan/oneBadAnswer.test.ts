// Scan orchestrator (PLAN.md §10): one bad answer must not throw away the readings around it.
// The reset history (PID 31, 30, 4E) is the cleared-codes reveal, so a timeout on one PID must not lose the others.
import { describe, it, expect } from "vitest";
import { runScan } from "@/lib/scan/orchestrator";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";

const hero = getScenario("cleared-jetta")!;

/** The hero car, with `patch` able to replace the adapter's answer (a list of lines) to any command. */
function heroScan(patch: (command: string, real: string[] | null) => string[] | null) {
  const transport = new MockTransport(hero, { latencyMs: [0, 1], fragment: false });
  const respond = transport.ecu.respond.bind(transport.ecu);
  transport.ecu.respond = (command: string) => patch(command.replace(/\s+/g, "").toUpperCase(), respond(command));
  return runScan({ transport, userOdometerKm: hero.vehicle.userOdometerKm, commandTimeoutMs: 200 });
}

const steps = (errors: Array<{ step: string }>) => errors.map((e) => e.step);

describe("a bad answer inside a scan step", () => {
  it("keeps distance and warm-ups since reset when the minutes PID (4E) answers garbage", async () => {
    const result = await heroScan((c, real) => (c === "014E" ? ["7E8 03 41 4E"] : real));
    expect(result.sinceCleared).toEqual({
      distanceKm: 15,
      warmups: 2,
      minutes: null,
      saturated: { distance: false, warmups: false },
    });
    expect(result.withMil).toEqual({ distanceKm: 0, minutes: 0 });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("keeps the reset history when the minutes PID never answers", async () => {
    const result = await heroScan((c, real) => (c === "014E" ? null : real));
    expect(result.sinceCleared).toMatchObject({ distanceKm: 15, warmups: 2, minutes: null });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("keeps the reset history when the distance-with-light-on PID (21) answers garbage", async () => {
    const result = await heroScan((c, real) => (c === "0121" ? ["7E8 04 41 21 00"] : real));
    expect(result.sinceCleared).toEqual({
      distanceKm: 15,
      warmups: 2,
      minutes: 25,
      saturated: { distance: false, warmups: false },
    });
    expect(result.withMil).toEqual({ distanceKm: null, minutes: 0 });
    expect(steps(result.errors)).toEqual(["history"]);
  });

  it("reads monitors and codes when a second module sends a short monitor-status answer", async () => {
    const clean = await heroScan((_, real) => real);
    const result = await heroScan((c, real) => (c === "0101" && real ? [...real, "7E9 04 41 01 00 00"] : real));
    expect(result.monitors).toEqual(clean.monitors);
    expect(result.mil).toEqual({ on: false, dtcCount: 0 });
    expect(result.dtcs).toEqual([{ code: "P0420", kind: "permanent", ecu: "7E8", system: "powertrain", generic: true }]);
    expect(result.errors).toEqual([]);
  });

  it("still reads pending and permanent codes when the stored-codes answer (03) is garbage", async () => {
    const result = await heroScan((c, real) => (c === "03" ? ["7E8 10 0A 43 04 01 01 02 02"] : real));
    expect(result.dtcs).toEqual([{ code: "P0420", kind: "permanent", ecu: "7E8", system: "powertrain", generic: true }]);
    expect(result.monitors).toMatchObject({ catalyst: { state: "incomplete" } });
    expect(steps(result.errors)).toEqual(["mil"]);
  });

  it("changes nothing for a clean scan", async () => {
    const result = await heroScan((_, real) => real);
    expect(result.errors).toEqual([]);
    expect(result.sinceCleared).toEqual({ distanceKm: 15, warmups: 2, minutes: 25, saturated: { distance: false, warmups: false } });
  });
});
