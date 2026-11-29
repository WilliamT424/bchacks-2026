// Scripted demo drives (team update, idea 2): the stories they tell, offline and recorded live.
import { describe, it, expect } from "vitest";
import { recordDrive } from "@/lib/drive/recorder";
import { checkFuelTrim } from "@/lib/drive/rules/fuelTrim";
import { checkWarmup } from "@/lib/drive/rules/warmup";
import { MockTransport } from "@/lib/obd/transports/mock";
import { attachDemoDrive, DEMO_DRIVES, demoClock, getDemoDrive, syntheticDrive } from "@/lib/sim/drives";
import { getScenario } from "@/lib/sim/scenarios";

const firstSeen = (code: string, checks: { t: number; pending: string[]; stored: string[] }[]) =>
  checks.find((c) => c.pending.includes(code) || c.stored.includes(code))?.t;

describe("demo drives", () => {
  it("belong to existing demo cars", () => {
    for (const drive of DEMO_DRIVES) {
      const scenario = getScenario(drive.scenarioId);
      expect(scenario, drive.id).toBeDefined();
      expect(scenario!.ecus.map((e) => e.id), drive.id).toContain(drive.ecuId);
    }
  });

  it("hero drive: warm engine, highway cruise, P0420 back after 9 minutes", () => {
    const recording = syntheticDrive(getDemoDrive("cleared-jetta-drive")!);
    expect(recording.samples).toHaveLength(721);
    expect(recording.dtcChecks.map((c) => c.t)).toEqual(Array.from({ length: 13 }, (_, i) => i * 60_000));
    expect(firstSeen("P0420", recording.dtcChecks)).toBe(9 * 60_000);
    expect(Math.max(...recording.samples.map((s) => s.speedKph ?? 0))).toBe(100);
    expect(recording.samples[0]).toMatchObject({ speedKph: 0, rpm: 700, coolantC: 83 });
    expect(checkWarmup(recording)).toBeNull();
    expect(checkFuelTrim(recording)).toBeNull();
  });

  it("civic drive: never warms up and sets P0128 after 8 minutes", () => {
    const recording = syntheticDrive(getDemoDrive("clean-civic-drive")!);
    expect(Math.max(...recording.samples.map((s) => s.coolantC ?? 0))).toBeLessThan(75);
    expect(firstSeen("P0128", recording.dtcChecks)).toBe(8 * 60_000);
    expect(checkWarmup(recording)).toMatchObject({
      id: "DRIVE-WARMUP",
      severity: "medium",
      title: "Engine never reached normal temperature",
      evidence: [
        { label: "Highest coolant temperature", value: "68 °C" },
        { label: "Drive length", value: "14 min" },
      ],
    });
  });

  it("demoClock runs faster than the real clock", () => {
    let real = 1000;
    const clock = demoClock(30, () => real);
    expect(clock()).toBe(1000);
    real += 2000;
    expect(clock()).toBe(61_000);
  });
});

describe("recording a demo drive live", () => {
  it("the recorder sees the civic warm up to 68 °C and catches P0128", async () => {
    const scenario = getScenario("clean-civic")!;
    const transport = new MockTransport(scenario, { latencyMs: [0, 1] });
    await transport.connect();
    transport.ecu.respond("ATE0");
    transport.ecu.respond("0100");

    let now = 0; // drive time, advanced one minute per recorded sample
    const clock = () => now;
    const stop = attachDemoDrive(transport.ecu, getDemoDrive("clean-civic-drive")!, clock);
    const controller = new AbortController();
    const recording = await recordDrive({
      transport,
      supportedPids: Object.fromEntries(scenario.ecus.map((e) => [e.id, e.supportedPids])),
      signal: controller.signal,
      intervalMs: 0,
      now: clock,
      onSample: () => {
        now += 60_000;
        if (now > 14 * 60_000) controller.abort();
      },
    });
    stop();

    const coolant = recording.samples.map((s) => s.coolantC);
    expect(coolant[0]).toBe(15);
    expect(Math.max(...coolant.map((c) => c ?? 0))).toBe(68);
    expect(firstSeen("P0128", recording.dtcChecks)).toBe(8 * 60_000);
    expect(recording.samples.some((s) => s.speedKph === 100)).toBe(true);
    expect(checkWarmup(recording)?.id).toBe("DRIVE-WARMUP");
  });

  it("leaves the shared scenario untouched", () => {
    expect(getScenario("clean-civic")!.ecus[0].values.coolantC).toBe(86);
    expect(getScenario("clean-civic")!.ecus[0].pending).toEqual([]);
  });
});
