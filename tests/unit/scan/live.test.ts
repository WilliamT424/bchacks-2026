// Live data stream (issue #69): values follow the car as it changes (revving moves RPM), fast PIDs every
// round and slow ones every few, stop, a dropped link, a car with no live PIDs, and the read-only rule.
import { describe, expect, it } from "vitest";
import { isAllowedCommand } from "@/lib/obd/guard";
import { MockTransport } from "@/lib/obd/transports/mock";
import { streamLiveData, type LiveSample } from "@/lib/scan/live";
import { getScenario } from "@/lib/sim/scenarios";
import type { Scenario } from "@/lib/sim/scenario";

const hero = getScenario("cleared-jetta")!;
const supportedOf = (s: Scenario) => Object.fromEntries(s.ecus.map((e) => [e.id, e.supportedPids]));

/** A mock car already set up by a scan (headers on, echo off), recording every command sent. */
async function readyTransport(scenario: Scenario) {
  const transport = new MockTransport(scenario, { latencyMs: [0, 1] });
  await transport.connect();
  transport.ecu.respond("ATE0");
  transport.ecu.respond("0100");
  const sent: string[] = [];
  const write = transport.write.bind(transport);
  transport.write = (ascii: string) => {
    sent.push(ascii.trim());
    return write(ascii);
  };
  return { transport, sent };
}

describe("streamLiveData", () => {
  it("follows the engine when it is revved, instead of showing one snapshot", async () => {
    const { transport } = await readyTransport(hero);
    const engine = hero.ecus[0].id;
    const controller = new AbortController();
    const samples: LiveSample[] = [];
    const end = await streamLiveData({
      transport,
      supportedPids: supportedOf(hero),
      signal: controller.signal,
      onSample: (s) => {
        samples.push(s);
        // Rev the engine after the first round, then stop after the third.
        if (samples.length === 1) transport.ecu.update(engine, { values: { rpm: 3200, speedKph: 0 } });
        if (samples.length === 3) controller.abort();
      },
    });
    expect(end).toEqual({ endedBy: "stopped", rounds: 3 });
    expect(samples[0].values.rpm).toBe(680);
    expect(samples[1].values.rpm).toBe(3200);
    expect(samples[2].values.rpm).toBe(3200);
  });

  it("reads coolant and voltage only every few rounds", async () => {
    const { transport, sent } = await readyTransport(hero);
    const controller = new AbortController();
    const samples: LiveSample[] = [];
    await streamLiveData({
      transport,
      supportedPids: supportedOf(hero),
      signal: controller.signal,
      slowEvery: 3,
      onSample: (s) => {
        samples.push(s);
        if (samples.length === 4) controller.abort();
      },
    });
    expect(samples.map((s) => s.values.coolantC !== undefined)).toEqual([true, false, false, true]);
    expect(samples.every((s) => s.values.rpm !== undefined)).toBe(true);
    expect(sent.filter((c) => c === "0105")).toHaveLength(2);
    // Read-only: every command is on the allowlist, and nothing but mode 01 is sent.
    for (const command of sent) {
      expect(isAllowedCommand(command)).toBe(true);
      expect(command.startsWith("01")).toBe(true);
    }
  });

  it("ends cleanly when Bluetooth drops", async () => {
    const dropping = getScenario("drop-mid-scan")!;
    const transport = new MockTransport(dropping, { latencyMs: [0, 1] });
    await transport.connect();
    const end = await streamLiveData({ transport, supportedPids: supportedOf(dropping), signal: new AbortController().signal, onSample: () => {} });
    expect(end.endedBy).toBe("disconnected");
  });

  it("sends nothing when stopped first or when the car supports no live PIDs", async () => {
    const { transport, sent } = await readyTransport(hero);
    const controller = new AbortController();
    controller.abort();
    expect(await streamLiveData({ transport, supportedPids: supportedOf(hero), signal: controller.signal, onSample: () => {} })).toEqual({
      endedBy: "stopped",
      rounds: 0,
    });
    expect(await streamLiveData({ transport, supportedPids: { "7E8": ["01"] }, signal: new AbortController().signal, onSample: () => {} })).toEqual({
      endedBy: "unsupported",
      rounds: 0,
    });
    expect(sent).toEqual([]);
  });
});
