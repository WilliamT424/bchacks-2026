import { describe, expect, it } from "vitest";
import { ALERT_SAMPLES, liveCheck } from "@/lib/drive/alerts";
import type { DriveSample } from "@/lib/drive/types";
import { getDemoDrive, syntheticDrive } from "@/lib/sim/drives";

const NORMAL: DriveSample = { t: 0, rpm: 2000, coolantC: 90, moduleV: 14.1 };
const run = (over: Partial<DriveSample>) => Array.from({ length: ALERT_SAMPLES }, () => ({ ...NORMAL, ...over }));
const ids = (recent: DriveSample[]) => liveCheck(recent).alerts.map((a) => a.id);

/** Every alert raised at any moment of a drive. */
function alertsOver(samples: DriveSample[]) {
  return new Set(samples.flatMap((_, i) => ids(samples.slice(0, i + 1))));
}

const demo = (id: string) => syntheticDrive(getDemoDrive(id)!).samples;

describe("liveCheck", () => {
  it("raises nothing over the Jetta's normal drive", () => {
    expect(alertsOver(demo("cleared-jetta-drive"))).toEqual(new Set());
  });

  it("flags the Civic's cold engine after ten minutes, with the reading and the limit", () => {
    const samples = demo("clean-civic-drive");
    expect(alertsOver(samples)).toEqual(new Set(["LIVE-COLD"]));
    expect(ids(samples.filter((s) => s.t < 9 * 60_000))).toEqual([]);
    expect(liveCheck(samples).alerts[0].detail).toBe("Coolant reads 68 °C. Flagged below 75 °C after 10 minutes of recording.");
  });

  it("raises nothing and says what it couldn't check when values are missing", () => {
    const samples = demo("clean-civic-drive").map(({ t, speedKph }) => ({ t, speedKph }));
    expect(alertsOver(samples)).toEqual(new Set());
    expect(liveCheck(samples).unchecked).toEqual(["voltage", "coolant temperature"]);
  });

  it("raises nothing without readings, as when they go stale", () => {
    expect(liveCheck([])).toEqual({ alerts: [], unchecked: ["voltage", "coolant temperature"] });
  });

  it("flags low and high voltage and a hot engine", () => {
    expect(ids(run({ moduleV: 12.7 }))).toEqual(["LIVE-VOLTAGE-LOW"]);
    expect(ids(run({ moduleV: 15.1 }))).toEqual(["LIVE-VOLTAGE-HIGH"]);
    expect(ids(run({ coolantC: 110, moduleV: 12.0 }))).toEqual(["LIVE-HOT", "LIVE-VOLTAGE-LOW"]);
    expect(ids(run({ moduleV: 12.8, coolantC: 109 }))).toEqual([]);
  });

  it("doesn't judge charging with the engine off or its speed unknown", () => {
    for (const rpm of [0, undefined]) {
      expect(liveCheck(run({ rpm, moduleV: 12.2 }))).toEqual({ alerts: [], unchecked: ["voltage"] });
    }
  });

  it("waits for the condition to hold, and never alerts on a value the newest reading lacks", () => {
    expect(ids([NORMAL, NORMAL, { ...NORMAL, moduleV: 12.0 }])).toEqual([]);
    expect(ids(run({ coolantC: 115 }).slice(1))).toEqual([]);
    expect(ids([...run({ coolantC: 115 }), { t: 1, rpm: 2000, moduleV: 14.1 }])).toEqual([]);
  });

  it("uses the dealer's units", () => {
    expect(liveCheck(run({ coolantC: 115 }), "imperial").alerts[0].detail).toBe("Coolant reads 239 °F. Flagged at 230 °F or more.");
  });
});
