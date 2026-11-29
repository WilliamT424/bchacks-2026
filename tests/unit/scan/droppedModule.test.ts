// A module dropped from an answer (isotp.ts) must still be recorded, so a lost code list isn't taken for an empty one.
import { describe, it, expect } from "vitest";
import { runScan } from "@/lib/scan/orchestrator";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";

const hero = getScenario("cleared-jetta")!;
/** A first frame from the transmission with nothing after it. */
const CUT_SHORT = "7E9 10 0A 43 04 01 01 02 02";

function heroScan(broken: string[]) {
  const transport = new MockTransport(hero, { latencyMs: [0, 1], fragment: false });
  const respond = transport.ecu.respond.bind(transport.ecu);
  transport.ecu.respond = (command: string) => {
    const real = respond(command);
    return real && broken.includes(command.replace(/\s+/g, "").toUpperCase()) ? [...real, CUT_SHORT] : real;
  };
  return runScan({ transport, userOdometerKm: hero.vehicle.userOdometerKm, commandTimeoutMs: 200 });
}

describe("a module dropped from an answer", () => {
  it("is recorded against the step, and the other module's codes are kept", async () => {
    const result = await heroScan(["03"]);
    expect(result.errors).toEqual([{ step: "mil", code: expect.any(String), message: expect.stringContaining("7E9") }]);
    expect(result.dtcs.map((d) => d.code)).toEqual(["P0420"]);
    expect(result.complete).toBe(true);
  });

  it("is recorded once per step, however many of its answers were broken", async () => {
    const result = await heroScan(["03", "07", "0A"]);
    expect(result.errors.map((e) => e.step)).toEqual(["mil"]);
  });

  it("is recorded during the handshake", async () => {
    const result = await heroScan(["0100"]);
    expect(result.errors.map((e) => e.step)).toEqual(["handshake"]);
  });

  it("records nothing for a clean scan", async () => {
    expect((await heroScan([])).errors).toEqual([]);
  });
});
