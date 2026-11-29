// @vitest-environment node
// The live demo path end to end: a mock car → mock Bluetooth → ELM327 session → scan orchestrator →
// the server's enrichment (mock fixtures) and red-flag rules. Each car must tell the same story as the
// backend's ready-made demo scan for it (src/lib/demo), so demo mode looks the same whichever path the UI uses.
import { describe, expect, it } from "vitest";
import { evaluateRedFlags } from "@/app/api/_lib/redflags";
import { getDemoScenario } from "@/lib/demo";
import { enrichScan } from "@/lib/enrich/enrich";
import { MockTransport } from "@/lib/obd/transports/mock";
import { confidenceForScan } from "@/lib/rules/confidence";
import { runScan } from "@/lib/scan/orchestrator";
import { getScenario } from "@/lib/sim/scenarios";

async function liveScan(id: string) {
  const scenario = getScenario(id)!;
  const transport = new MockTransport(scenario, { latencyMs: [0, 1] });
  const scan = await runScan({ transport, userOdometerKm: scenario.vehicle.userOdometerKm, scenarioId: id });
  const { vehicle, recalls } = await enrichScan(scan, null, { mode: "mock" });
  return { scan, flags: evaluateRedFlags(scan, vehicle, recalls) };
}

describe("live scan of each demo car", () => {
  it.each(["cleared-jetta", "misfire-f150", "lean-camry", "clean-civic"])(
    "%s gives the same red flags and confidence as the backend's demo scan",
    async (id) => {
      const { scan, flags } = await liveScan(id);
      const expected = getDemoScenario(id)!.expected;
      expect(flags.map((f) => f.id)).toEqual(expected.redFlags);
      expect(confidenceForScan(scan, flags).level).toBe(expected.confidence);
    },
  );

  it("opens the hero demo with the cleared-codes reveal", async () => {
    const { flags } = await liveScan("cleared-jetta");
    expect(flags.slice(0, 2).map((f) => f.title)).toEqual([
      "Hidden fault: P0420 still in memory",
      "Codes cleared 9 miles ago",
    ]);
  });

  it("flags the odometer mismatch", async () => {
    const { flags } = await liveScan("odo-mismatch-civic");
    expect(flags.map((f) => f.id)).toContain("RF-ODO-MISMATCH");
  });

  it("flags a scan cut short by a Bluetooth drop", async () => {
    const { scan, flags } = await liveScan("drop-mid-scan");
    expect(scan.complete).toBe(false);
    expect(flags.map((f) => f.id)).toContain("RF-SCAN-INCOMPLETE");
  });
});
