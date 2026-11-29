// Test-drive PIDs (PLAN.md §8.6): fuel trims, mass air flow and throttle, so the drive recorder keeps them.
import { describe, it, expect } from "vitest";
import { decodePid, PID_DECODERS } from "@/lib/obd/pids";
import { recordDrive } from "@/lib/drive/recorder";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";
import type { Scenario } from "@/lib/sim/scenario";

describe("test-drive PID decoders", () => {
  it("decodes short- and long-term fuel trim (06, 07) as (A - 128) * 100 / 128", () => {
    for (const pid of [0x06, 0x07]) {
      expect(decodePid(pid, [0x80])).toBe(0);
      expect(decodePid(pid, [0x00])).toBe(-100);
      expect(decodePid(pid, [0xff])).toBeCloseTo(99.21875, 6);
      expect(decodePid(pid, [0x8a])).toBeCloseTo(7.8125, 6);
    }
  });

  it("decodes mass air flow (10) as (256A + B) / 100 grams per second", () => {
    expect(decodePid(0x10, [0x01, 0xf4])).toBe(5);
    expect(decodePid(0x10, [0x00, 0x00])).toBe(0);
    expect(decodePid(0x10, [0xff, 0xff])).toBeCloseTo(655.35, 6);
  });

  it("decodes throttle position (11) as A * 100 / 255, rounded like the other percentages", () => {
    expect(decodePid(0x11, [0xff])).toBe(100);
    expect(decodePid(0x11, [0x00])).toBe(0);
    expect(decodePid(0x11, [0x33])).toBe(20);
  });

  it("declares how many bytes each needs", () => {
    expect([0x06, 0x07, 0x10, 0x11].map((pid) => PID_DECODERS[pid]?.bytes)).toEqual([1, 1, 2, 1]);
  });

  it("keeps the existing decoders", () => {
    expect(decodePid(0x0c, [0x0a, 0xa0])).toBe(680);
    expect(decodePid(0x42, [0x37, 0x0a])).toBeCloseTo(14.09, 6);
  });

  it("lets the drive recorder fill the fuel trim, air flow and throttle fields", async () => {
    const hero = getScenario("cleared-jetta")!;
    // The hero car with drive values set, as the scripted demo drives set them.
    const car: Scenario = {
      ...hero,
      ecus: hero.ecus.map((ecu, i) =>
        i === 0 ? { ...ecu, values: { ...ecu.values, stftPct: 1.6, ltftPct: 3.1, mafGs: 4.2, throttlePct: 15 } } : ecu,
      ),
    };
    const transport = new MockTransport(car, { latencyMs: [0, 1] });
    await transport.connect();
    transport.ecu.respond("ATE0");
    transport.ecu.respond("0100");
    const controller = new AbortController();
    const recording = await recordDrive({
      transport,
      supportedPids: Object.fromEntries(car.ecus.map((e) => [e.id, e.supportedPids])),
      signal: controller.signal,
      intervalMs: 0,
      onSample: () => controller.abort(),
    });
    const sample = recording.samples[0];
    // The mock car rounds each value to whole bytes, so trims come back in steps of 0.78125 %.
    expect(sample.stftPct).toBeCloseTo(1.5625, 6);
    expect(sample.ltftPct).toBeCloseTo(3.125, 6);
    expect(sample.mafGs).toBeCloseTo(4.2, 6);
    expect(sample.throttlePct).toBe(15);
  });
});
