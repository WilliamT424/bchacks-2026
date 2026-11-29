// Test-drive recorder (team update, idea 2): samples, code checks, stopping, drops and the read-only rule.
import { describe, it, expect } from "vitest";
import { recordDrive } from "@/lib/drive/recorder";
import type { DriveSample } from "@/lib/drive/types";
import { isAllowedCommand } from "@/lib/obd/guard";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";
import type { Scenario } from "@/lib/sim/scenario";

const hero = getScenario("cleared-jetta")!;
const supportedOf = (s: Scenario) => Object.fromEntries(s.ecus.map((e) => [e.id, e.supportedPids]));

/** A mock car already set up by a scan (headers on, echo off), recording every command sent. */
async function readyTransport(scenario: Scenario) {
  const transport = new MockTransport(scenario, { latencyMs: [0, 1] });
  await transport.connect();
  transport.ecu.respond("ATE0");
  transport.ecu.respond("0100"); // the protocol search already happened during the scan
  const sent: string[] = [];
  const write = transport.write.bind(transport);
  transport.write = (ascii: string) => {
    sent.push(ascii.trim());
    return write(ascii);
  };
  return { transport, sent };
}

describe("recordDrive", () => {
  it("records samples of the supported drive PIDs and checks codes at the start", async () => {
    const { transport } = await readyTransport(hero);
    const controller = new AbortController();
    const samples: DriveSample[] = [];
    const recording = await recordDrive({
      transport,
      supportedPids: supportedOf(hero),
      signal: controller.signal,
      intervalMs: 0,
      onSample: (s) => {
        samples.push(s);
        if (samples.length === 3) controller.abort();
      },
    });
    expect(recording.samples).toHaveLength(3);
    expect(recording.samples[0]).toMatchObject({ speedKph: 0, rpm: 680, coolantC: 83, moduleV: 14.09, loadPct: 20 });
    expect(recording.dtcChecks[0]).toEqual({ t: expect.any(Number), pending: [], stored: [] });
    expect(recording.endedBy).toBe("stopped");
    expect(recording.schemaVersion).toBe(1);
  });

  it("only asks for supported PIDs and only sends allowlisted commands", async () => {
    const { transport, sent } = await readyTransport(hero);
    const controller = new AbortController();
    let count = 0;
    await recordDrive({
      transport,
      supportedPids: supportedOf(hero),
      signal: controller.signal,
      intervalMs: 0,
      onSample: () => ++count === 2 && controller.abort(),
    });
    expect(sent.filter((c) => !isAllowedCommand(c))).toEqual([]);
    expect(sent.some((c) => c.startsWith("04"))).toBe(false);
    expect(sent).not.toContain("0110"); // the hero car doesn't report mass air flow
    expect(sent).toContain("010D");
  });

  it("catches a code that appears during the drive", async () => {
    const { transport } = await readyTransport(hero);
    const controller = new AbortController();
    let rounds = 0;
    let clock = 0;
    const recording = await recordDrive({
      transport,
      supportedPids: supportedOf(hero),
      signal: controller.signal,
      intervalMs: 0,
      dtcEveryMs: 60_000,
      now: () => clock,
      onSample: () => {
        rounds++;
        clock += 30_000; // each round takes 30 s of drive time
        if (rounds === 3) transport.ecu.update("7E8", { pending: ["P0420"] });
        if (rounds === 6) controller.abort();
      },
    });
    expect(recording.dtcChecks.map((c) => c.t)).toEqual([0, 60_000, 120_000]);
    expect(recording.dtcChecks.map((c) => c.pending)).toEqual([[], [], ["P0420"]]);
    expect(recording.samples.map((s) => s.t)).toEqual([0, 30_000, 60_000, 90_000, 120_000, 150_000]);
  });

  it("stops at the time limit", async () => {
    const { transport } = await readyTransport(hero);
    let clock = 0;
    const recording = await recordDrive({
      transport,
      supportedPids: supportedOf(hero),
      signal: new AbortController().signal,
      intervalMs: 0,
      maxDurationMs: 100_000,
      now: () => clock,
      onSample: () => (clock += 40_000),
    });
    expect(recording.endedBy).toBe("time-limit");
    expect(recording.samples).toHaveLength(3);
    expect(recording.durationMs).toBe(120_000);
  });

  it("keeps what it has when Bluetooth drops", async () => {
    const dropping = getScenario("drop-mid-scan")!;
    const transport = new MockTransport(dropping, { latencyMs: [0, 1] });
    await transport.connect();
    const recording = await recordDrive({
      transport,
      supportedPids: supportedOf(dropping),
      signal: new AbortController().signal,
      intervalMs: 0,
    });
    expect(recording.endedBy).toBe("disconnected");
    expect(recording.samples.length).toBeGreaterThan(0);
  });

  it("records nothing when stopped before it starts", async () => {
    const { transport } = await readyTransport(hero);
    const controller = new AbortController();
    controller.abort();
    const recording = await recordDrive({ transport, supportedPids: supportedOf(hero), signal: controller.signal });
    expect(recording.samples).toEqual([]);
    expect(recording.endedBy).toBe("stopped");
  });
});
