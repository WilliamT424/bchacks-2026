// Scan orchestrator (PLAN.md §10): golden transcript, every scenario round-trips, failures, drop and resume.
import { describe, it, expect } from "vitest";
import { runScan, ScanFailedError, stoppedAt, type ScanEvent } from "@/lib/scan/orchestrator";
import { ScanResultSchema, type ScanResult } from "@/lib/scan/types";
import { MockTransport } from "@/lib/obd/transports/mock";
import { isAllowedCommand } from "@/lib/obd/guard";
import { getScenario, SCENARIOS } from "@/lib/sim/scenarios";
import type { Scenario } from "@/lib/sim/scenario";
import heroFixture from "../../fixtures/scans/cleared-jetta.json";
import { replayTransport, ScriptTransport } from "../../helpers/obdFakes";
import { loadTranscript } from "../../helpers/transcript";

/** Deterministic pseudo-random numbers, so fragment sizes repeat between runs. */
function seeded(seed = 42) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

const fast = (scenario: Scenario) => new MockTransport(scenario, { latencyMs: [0, 1], random: seeded() });
const scan = (scenario: Scenario, extra: Partial<Parameters<typeof runScan>[0]> = {}) =>
  runScan({ transport: fast(scenario), userOdometerKm: scenario.vehicle.userOdometerKm, scenarioId: scenario.id, ...extra });

const codes = (result: ScanResult, kind: string) =>
  result.dtcs.filter((d) => d.kind === kind).map((d) => `${d.code}@${d.ecu}`);

describe("the hero car", () => {
  it("decodes the golden transcript as Appendix B.1 expects", async () => {
    const result = await runScan({ transport: replayTransport("cleared-jetta.txt"), userOdometerKm: 180890 });
    expect(ScanResultSchema.safeParse(result).success).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.vin).toEqual({ value: "3VWD17AJ9EM359623", source: "obd", checkDigitValid: true });
    expect(result.mil).toEqual({ on: false, dtcCount: 0 });
    expect(result.monitors.catalyst?.state).toBe("incomplete");
    expect(result.monitors.evap?.state).toBe("incomplete");
    expect(result.monitors.o2Sensor?.state).toBe("incomplete");
    expect(result.monitors.o2Heater?.state).toBe("complete");
    expect(result.dtcs).toEqual([{ code: "P0420", kind: "permanent", ecu: "7E8", system: "powertrain", generic: true }]);
    expect(result.sinceCleared).toEqual({ distanceKm: 15, warmups: 2, minutes: 25, saturated: { distance: false, warmups: false } });
    expect(result.withMil).toEqual({ distanceKm: 0, minutes: 0 });
    expect(result.live).toMatchObject({ coolantC: 83, rpm: 680, speedKph: 0, moduleV: 14.09 });
    expect(result.odometer).toEqual({ pidKm: null, userKm: 180890 });
    expect(result.engineRunning).toBe(true);
    expect(result.freezeFrame).toBeNull();
    expect(result.adapter).toEqual({
      version: "ELM327 v1.5",
      protocol: "6",
      protocolLabel: "ISO 15765-4 CAN (11 bit ID, 500 kbaud)",
      voltage: 14.1,
    });
    expect(result.supportedPids["7E8"]).toEqual(
      "01 03 04 05 06 07 0B 0C 0D 0E 0F 10 11 13 15 1C 1F 21 30 31 42 4D 4E".split(" "),
    );
  });

  it("gives the same findings over the mock car as the backend's hero fixture", async () => {
    const result = await scan(getScenario("cleared-jetta")!);
    for (const key of ["vin", "ecus", "mil", "monitors", "ignition", "dtcs", "sinceCleared", "withMil", "freezeFrame", "odometer", "engineRunning", "errors", "complete"] as const) {
      expect(result[key], key).toEqual(heroFixture[key]);
    }
    expect(result.live).toMatchObject(heroFixture.live);
  });

  it("emits running then done for every step, in order", async () => {
    const events: ScanEvent[] = [];
    await scan(getScenario("cleared-jetta")!, { onEvent: (e) => events.push(e) });
    expect(events.filter((e) => e.status === "running").map((e) => e.step)).toEqual([
      "connect", "handshake", "discover", "vin", "mil", "readiness", "history", "freeze", "live",
    ]);
    expect(events.every((e) => e.status === "running" || e.status === "done")).toBe(true);
    expect(events.find((e) => e.step === "vin" && e.status === "done")?.detail).toBe("3VWD17AJ9EM359623");
  });

  it("only ever sends allowlisted commands, and never mode 04", async () => {
    const transport = fast(getScenario("cleared-jetta")!);
    const sent: string[] = [];
    const write = transport.write.bind(transport);
    transport.write = (ascii: string) => {
      sent.push(ascii.trim());
      return write(ascii);
    };
    await runScan({ transport, userOdometerKm: 1 });
    expect(sent.length).toBeGreaterThan(20);
    expect(sent.filter((c) => !isAllowedCommand(c))).toEqual([]);
    expect(sent.some((c) => c.startsWith("04"))).toBe(false);
  });

  it("finishes under 6 seconds at demo latency (§10.3)", async () => {
    const scenario = getScenario("cleared-jetta")!;
    const result = await runScan({ transport: new MockTransport(scenario), userOdometerKm: 1 });
    expect(result.complete).toBe(true);
    expect(result.durationMs).toBeLessThan(6000);
  }, 10000);
});

describe("every scenario round-trips (§20.3)", () => {
  const scannable = SCENARIOS.filter((s) => !s.adapter.behavior);
  it.each(scannable.map((s) => [s.id, s] as const))("%s", async (_, scenario) => {
    const result = await scan(scenario);
    expect(ScanResultSchema.safeParse(result).success).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.errors).toEqual([]);

    const engine = scenario.ecus[0];
    expect(result.ecus).toEqual(scenario.ecus.map((e) => e.id));
    expect(result.vin.value).toBe(scenario.vehicle.vin);
    expect(result.mil.on).toBe(scenario.ecus.some((e) => e.mil));
    expect(result.mil.dtcCount).toBe(scenario.ecus.reduce((n, e) => n + e.stored.length, 0));
    for (const kind of ["stored", "pending", "permanent"] as const) {
      expect(codes(result, kind).sort(), kind).toEqual(scenario.ecus.flatMap((e) => e[kind].map((c) => `${c}@${e.id}`)).sort());
    }
    for (const [name, state] of Object.entries(engine.monitors)) {
      expect(result.monitors[name as keyof typeof result.monitors]?.state, name).toBe(state);
    }
    const v = engine.values;
    expect(result.sinceCleared.distanceKm).toBe(v.clearedDistanceKm ?? null);
    expect(result.sinceCleared.warmups).toBe(v.clearedWarmups ?? null);
    expect(result.sinceCleared.minutes).toBe(v.clearedMinutes ?? null);
    expect(result.withMil).toEqual({ distanceKm: v.milDistanceKm ?? null, minutes: v.milMinutes ?? null });
    expect(result.live).toEqual(
      Object.fromEntries(
        (["loadPct", "coolantC", "rpm", "speedKph", "runtimeS", "fuelPct", "moduleV"] as const)
          .filter((k) => v[k] !== undefined)
          .map((k) => [k, v[k]]),
      ),
    );
    expect(result.odometer.pidKm).toBe(v.odometerKm ?? null);
    expect(result.engineRunning).toBe(scenario.vehicle.engineRunning);
    expect(result.adapter.voltage).toBe(scenario.adapter.voltage);
  });

  it("reads the misfire freeze frame and saturation caps", async () => {
    const result = await scan(getScenario("misfire-f150")!);
    expect(result.freezeFrame).toEqual({ dtc: "P0301", rpm: 1850, coolantC: 90, speedKph: 56, loadPct: 42 });
    expect(result.sinceCleared.saturated).toEqual({ distance: false, warmups: true });
    expect(codes(result, "stored")).toEqual(["P0301@7E8", "P0300@7E8"]);
  });

  it("reads the odometer that gives the mismatch away", async () => {
    const result = await scan(getScenario("odo-mismatch-civic")!);
    expect(result.odometer).toEqual({ pidKm: 141200, userKm: 93342 });
  });
});

describe("failures", () => {
  it("fails the handshake when the ignition is off", async () => {
    const error = await scan(getScenario("no-connect")!).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ScanFailedError);
    expect(error).toMatchObject({ step: "handshake", code: "car_not_responding" });
    expect((error as ScanFailedError).message).toMatch(/ignition ON/);
    expect((error as ScanFailedError).action).toBe("Turn the ignition ON (engine running is best) and try again.");
    expect((error as ScanFailedError).partial.adapter.version).toBe("ELM327 v1.5");
  });

  it("fails to connect when no adapter answers", async () => {
    const silent: Scenario = {
      ...getScenario("cleared-jetta")!,
      adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 12, behavior: { failInit: "NO_ADAPTER" } },
    };
    const error = await scan(silent, { commandTimeoutMs: 10 }).catch((e: unknown) => e);
    expect(error).toMatchObject({ step: "connect", code: "adapter_not_found" });
  });

  it("stops on an older (non-CAN) protocol with a clear message", async () => {
    const transport = new ScriptTransport((command) => {
      if (command === "ATZ") return "ELM327 v1.5\r\r>";
      if (command === "ATDPN") return "A3\r\r>";
      if (command === "0100") return "SEARCHING...\r48 6B 10 41 00 BE 3F A8 13 C4\r\r>";
      return "OK\r\r>";
    });
    const error = await runScan({ transport, userOdometerKm: 1 }).catch((e: unknown) => e);
    expect(error).toMatchObject({ step: "handshake", code: "unsupported_protocol" });
    expect((error as Error).message).toMatch(/Older car protocol/);
  });

  it("records a non-fatal step failure and carries on", async () => {
    // The hero transcript, except the VIN answer is missing its first frame.
    const answers = new Map(loadTranscript("cleared-jetta.txt").map((e) => [e.command, e.response]));
    const transport = new ScriptTransport((command) =>
      command === "0902"
        ? "7E8 21 44 31 37 41 4A 39 45\r\r>"
        : `${(answers.get(command) ?? "NO DATA").split("\n").join("\r")}\r\r>`,
    );
    const result = await runScan({ transport, userOdometerKm: 1 });
    expect(result.complete).toBe(true);
    expect(result.errors).toEqual([{ step: "vin", code: "vin_unreadable", message: "The car didn't report its VIN." }]);
    expect(result.vin.value).toBeNull();
    expect(result.dtcs.map((d) => d.code)).toEqual(["P0420"]);
  });

  it("stops at the 90-second ceiling with partial results", async () => {
    let clock = 0;
    const result = await scan(getScenario("cleared-jetta")!, { now: () => (clock += 6000) }); // 6 s per command crosses 90 s
    expect(result.complete).toBe(false);
    expect(result.errors.at(-1)).toMatchObject({ code: "scan_incomplete" });
  });
});

describe("drop mid-scan and resume (§10.3)", () => {
  it("keeps partial results, then resumes only the missing steps", async () => {
    const dropping = getScenario("drop-mid-scan")!;
    const events: ScanEvent[] = [];
    const partial = await scan(dropping, { onEvent: (e) => events.push(e) });
    expect(partial.complete).toBe(false);
    // 7 setup + 3 handshake + 2 discovery commands, then the link drops on the VIN request.
    const stop = stoppedAt(partial);
    expect(stop).toBe("vin");
    expect(partial.errors).toEqual([{ step: stop, code: "disconnected", message: expect.stringMatching(/Bluetooth/) }]);
    expect(events.some((e) => e.status === "skipped")).toBe(true);
    expect(partial.vin.value).toBeNull();
    expect(partial.supportedPids["7E8"]).toContain("4E");

    // Reconnect to the same car (no more drops) and resume.
    const reconnected: Scenario = { ...dropping, adapter: { ...dropping.adapter, behavior: undefined } };
    const transport = fast(reconnected);
    const sent: string[] = [];
    const write = transport.write.bind(transport);
    transport.write = (ascii: string) => {
      sent.push(ascii.trim());
      return write(ascii);
    };
    const resumed = await runScan({ transport, userOdometerKm: partial.odometer.userKm, resume: partial });
    expect(resumed.complete).toBe(true);
    expect(resumed.errors).toEqual([]);
    expect(sent).not.toContain("0120"); // discovery had finished before the drop
    expect(sent).toContain("0902");

    const full = await scan(getScenario("cleared-jetta")!);
    for (const key of ["vin", "mil", "monitors", "dtcs", "sinceCleared", "withMil", "freezeFrame", "live", "odometer", "engineRunning", "supportedPids"] as const) {
      expect(resumed[key], key).toEqual(full[key]);
    }
  });
});
