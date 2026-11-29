import { describe, expect, it } from "vitest";
import { liveAlerts, SUSTAINED, WARMUP_MS } from "@/lib/drive/alerts";
import type { DriveSample } from "@/lib/drive/types";
import { DEMO_DRIVES, syntheticDrive } from "@/lib/sim/drives";

const normal: DriveSample = { t: 0, rpm: 2000, coolantC: 90, moduleV: 14.1 };
const run = (values: Partial<DriveSample>, count = SUSTAINED): DriveSample[] =>
  Array.from({ length: count }, (_, i) => ({ ...normal, ...values, t: i * 1000 }));
const ids = (samples: DriveSample[]) => liveAlerts(samples).alerts.map((alert) => alert.id);

/** Every alert a demo drive raises at any point while it plays. */
function seen(scenarioId: string): Set<string> {
  const { samples } = syntheticDrive(DEMO_DRIVES.find((d) => d.scenarioId === scenarioId)!);
  return new Set(samples.flatMap((_, i) => ids(samples.slice(0, i + 1))));
}

describe("live co-pilot alerts (#166)", () => {
  it("stays quiet on the normal demo drive", () => {
    expect(seen("cleared-jetta")).toEqual(new Set());
  });

  it("flags the cold engine on the Civic demo drive, only after 10 minutes", () => {
    expect(seen("clean-civic")).toEqual(new Set(["LIVE-COLD"]));
    const { samples } = syntheticDrive(DEMO_DRIVES.find((d) => d.scenarioId === "clean-civic")!);
    expect(ids(samples.filter((s) => s.t < WARMUP_MS))).toEqual([]);
  });

  it("flags heat and voltage, each with its value and basis", () => {
    expect(ids(run({ coolantC: 112 }))).toEqual(["LIVE-HOT"]);
    expect(ids(run({ moduleV: 12.2 }))).toEqual(["LIVE-VOLTAGE-LOW"]);
    expect(ids(run({ moduleV: 15.4 }))).toEqual(["LIVE-VOLTAGE-HIGH"]);
    const [alert] = liveAlerts(run({ coolantC: 112 }), "imperial").alerts;
    expect(alert.observed).toContain("234 °F");
    expect(alert.basis).toContain("230 °F");
  });

  it("ignores a single odd reading and voltage with the engine off", () => {
    expect(ids([...run({}), { ...normal, t: 3000, coolantC: 130, moduleV: 11 }])).toEqual([]);
    expect(ids(run({ moduleV: 12.2, rpm: 0 }))).toEqual([]);
  });

  it("can't raise an alert from missing readings, and says what wasn't checked", () => {
    const missing: DriveSample[] = [...run({ coolantC: 120, moduleV: 11 }), { t: 3000, rpm: 2000 }];
    expect(liveAlerts(missing)).toEqual({ alerts: [], unchecked: ["coolant temperature", "charging voltage"] });
    expect(ids(run({ moduleV: 11, rpm: undefined }))).toEqual([]);
  });

  it("says nothing before there are enough readings", () => {
    expect(liveAlerts(run({ coolantC: 130 }, SUSTAINED - 1))).toEqual({ alerts: [], unchecked: [] });
    expect(liveAlerts([])).toEqual({ alerts: [], unchecked: [] });
  });
});
