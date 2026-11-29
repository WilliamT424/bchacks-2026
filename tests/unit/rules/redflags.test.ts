// Protects the red-flag rules (PLAN.md §11): every rule just under, at and just over its threshold, the
// severity escalations, sort order, units in the copy, and the hero story (cleared 9 miles ago, P0420
// still in permanent memory).

import { describe, expect, it } from "vitest";
import type { Recall } from "@/lib/enrich/types";
import { evaluate, scanHeadline, THRESHOLDS, type EvaluateContext } from "@/lib/rules/redflags";
import type { RedFlag } from "@/lib/rules/types";
import { ScanResultSchema, type Dtc, type ScanResult } from "@/lib/scan/types";
import { heroScan } from "../../helpers/fixtures";

// A clean, fully-checked car: no codes, all monitors complete, reset long ago, healthy voltage.
function clean(overrides: Partial<ScanResult> = {}): ScanResult {
  return ScanResultSchema.parse({
    schemaVersion: 1,
    startedAt: "2026-11-28T02:10:00.000Z",
    finishedAt: "2026-11-28T02:10:05.000Z",
    durationMs: 5000,
    transport: "mock",
    adapter: { version: "ELM327 v1.5", protocol: "6", protocolLabel: "ISO 15765-4 (CAN 11/500)", voltage: 14.3 },
    vin: { value: "2HGFC2F55HH512345", source: "obd", checkDigitValid: true },
    ecus: ["7E8"],
    supportedPids: { "7E8": ["01", "05", "0C", "21", "30", "31", "42", "4D", "4E"] },
    mil: { on: false, dtcCount: 0 },
    monitors: {
      misfire: { state: "complete", continuous: true },
      fuelSystem: { state: "complete", continuous: true },
      components: { state: "complete", continuous: true },
      catalyst: { state: "complete", continuous: false },
      evap: { state: "complete", continuous: false },
      o2Sensor: { state: "complete", continuous: false },
      o2Heater: { state: "complete", continuous: false },
      egrVvt: { state: "unsupported", continuous: false },
    },
    ignition: "spark",
    dtcs: [],
    sinceCleared: { distanceKm: 12000, warmups: 255, minutes: 30000, saturated: { distance: false, warmups: true } },
    withMil: { distanceKm: 0, minutes: 0 },
    freezeFrame: null,
    live: { coolantC: 88, rpm: 700, moduleV: 14.3 },
    odometer: { pidKm: null, userKm: 93342 },
    engineRunning: true,
    errors: [],
    complete: true,
    ...overrides,
  });
}

const dtc = (code: string, kind: Dtc["kind"]): Dtc => ({
  code,
  kind,
  ecu: "7E8",
  system: code.startsWith("U") ? "network" : "powertrain",
  generic: code[1] === "0",
});

const ids = (scan: ScanResult, ctx?: EvaluateContext) => evaluate(scan, ctx).map((f) => f.id);
const find = (scan: ScanResult, id: string, ctx?: EvaluateContext): RedFlag | undefined => evaluate(scan, ctx).find((f) => f.id === id);
const reset = (distanceKm: number | null, warmups: number | null, minutes: number | null) => ({
  sinceCleared: { distanceKm, warmups, minutes, saturated: { distance: false, warmups: false } },
});
const recall: Recall = {
  campaignNumber: "FIXTURE-0001",
  component: "AIR BAGS",
  summary: "Fixture recall.",
  consequence: "Fixture.",
  remedy: "Fixture.",
  reportReceivedDate: null,
  source: "fixture",
};

describe("a clean car", () => {
  it("raises no flags", () => {
    expect(evaluate(clean())).toEqual([]);
  });
});

describe("RF-PERMANENT-ONLY", () => {
  it("fires for a permanent code with nothing stored", () => {
    const f = find(clean({ dtcs: [dtc("P0420", "permanent")] }), "RF-PERMANENT-ONLY");
    expect(f).toMatchObject({ severity: "high", title: "Hidden fault: P0420 still in memory", evidence: [{ label: "Permanent code", value: "P0420" }] });
    expect(f?.customerText).toContain("(catalytic converter efficiency below normal)");
  });

  it("doesn't fire when the code is also stored, or with no permanent code", () => {
    expect(ids(clean({ dtcs: [dtc("P0420", "permanent"), dtc("P0420", "stored")] }))).not.toContain("RF-PERMANENT-ONLY");
    expect(ids(clean({ dtcs: [dtc("P0420", "pending")] }))).not.toContain("RF-PERMANENT-ONLY");
  });

  it("doesn't fire when the trouble-code step failed, so stored codes may be unread", () => {
    const errors = [{ step: "mil", code: "malformed_response", message: "The car sent an unreadable answer." }];
    expect(ids(clean({ dtcs: [dtc("P0420", "permanent")], errors }))).not.toContain("RF-PERMANENT-ONLY");
  });

  it("lists each permanent code once, even from two ECUs", () => {
    const scan = clean({ dtcs: [dtc("P0420", "permanent"), { ...dtc("P0420", "permanent"), ecu: "7E9" }, dtc("P0442", "permanent")] });
    expect(find(scan, "RF-PERMANENT-ONLY")?.title).toBe("Hidden fault: P0420, P0442 still in memory");
  });
});

describe("RF-CLEARED-RECENT", () => {
  it.each([
    [159, true],
    [160, false],
    [161, false],
  ])("distance %i km (threshold 160) → fires: %s", (km, fires) => {
    expect(ids(clean(reset(km, 255, 30000))).includes("RF-CLEARED-RECENT")).toBe(fires);
  });

  it.each([
    [9, true],
    [10, false],
    [11, false],
  ])("%i warm-ups (threshold 10) → fires: %s", (warmups, fires) => {
    expect(ids(clean(reset(12000, warmups, 30000))).includes("RF-CLEARED-RECENT")).toBe(fires);
  });

  it.each([
    [299, true],
    [300, false],
    [301, false],
  ])("%i minutes (threshold 300) → fires: %s", (minutes, fires) => {
    expect(ids(clean(reset(12000, 255, minutes))).includes("RF-CLEARED-RECENT")).toBe(fires);
  });

  it("uses CLEARED_KM_THRESHOLD from the config", () => {
    expect(ids(clean(reset(200, 255, 30000)), { clearedKmThreshold: 250 })).toContain("RF-CLEARED-RECENT");
    expect(ids(clean(reset(200, 255, 30000)), { clearedKmThreshold: 200 })).not.toContain("RF-CLEARED-RECENT");
  });

  it("is medium with one condition, high with two or with a permanent-only code", () => {
    expect(find(clean(reset(100, 255, 30000)), "RF-CLEARED-RECENT")?.severity).toBe("medium");
    expect(find(clean(reset(100, 5, 30000)), "RF-CLEARED-RECENT")?.severity).toBe("high");
    expect(find(clean({ ...reset(100, 255, 30000), dtcs: [dtc("P0420", "permanent")] }), "RF-CLEARED-RECENT")?.severity).toBe("high");
  });

  it("ignores counters the car doesn't report", () => {
    expect(ids(clean(reset(null, null, null)))).not.toContain("RF-CLEARED-RECENT");
    expect(find(clean(reset(null, 3, null)), "RF-CLEARED-RECENT")?.title).toBe("Codes cleared 3 warm-ups ago");
    expect(find(clean(reset(null, null, 20)), "RF-CLEARED-RECENT")?.title).toBe("Codes cleared recently");
  });

  it("says the battery could also have reset the counters", () => {
    const f = find(clean(reset(15, 2, 25)), "RF-CLEARED-RECENT")!;
    expect(f.customerText).toContain("disconnecting the battery");
    expect(f.dealerText).toContain("the battery is disconnected");
  });
});

describe("RF-MONITORS-INCOMPLETE", () => {
  const withIncomplete = (...names: Array<"catalyst" | "evap" | "o2Sensor">) => {
    const scan = clean();
    for (const n of names) scan.monitors[n] = { state: "incomplete", continuous: false };
    return scan;
  };

  it("0 unfinished → no flag; 1 → info; 2 → medium", () => {
    expect(ids(withIncomplete())).not.toContain("RF-MONITORS-INCOMPLETE");
    expect(find(withIncomplete("evap"), "RF-MONITORS-INCOMPLETE")).toMatchObject({ severity: "info", title: "1 self-test not finished" });
    expect(find(withIncomplete("evap", "catalyst"), "RF-MONITORS-INCOMPLETE")).toMatchObject({ severity: "medium", title: "2 self-tests not finished" });
  });

  it("ignores continuous and unsupported monitors", () => {
    const scan = clean();
    scan.monitors.misfire = { state: "incomplete", continuous: true };
    scan.monitors.egrVvt = { state: "unsupported", continuous: false };
    expect(ids(scan)).not.toContain("RF-MONITORS-INCOMPLETE");
  });

  it("names the unfinished tests in plain English", () => {
    const f = find(withIncomplete("catalyst", "evap", "o2Sensor"), "RF-MONITORS-INCOMPLETE")!;
    expect(f.customerText).toBe(
      "Your car runs self-tests while you drive. 3 of them haven't finished yet: catalytic converter, fuel vapor (EVAP) system and oxygen sensors.",
    );
    expect(f.evidence).toEqual([
      { label: "Catalytic converter", value: "Not finished" },
      { label: "Fuel vapor (EVAP) system", value: "Not finished" },
      { label: "Oxygen sensors", value: "Not finished" },
    ]);
  });
});

describe("RF-MIL-ON", () => {
  it("fires only when the light is on", () => {
    expect(ids(clean())).not.toContain("RF-MIL-ON");
    const f = find(clean({ mil: { on: true, dtcCount: 1 }, dtcs: [dtc("P0171", "stored")] }), "RF-MIL-ON");
    expect(f).toMatchObject({ severity: "high", title: "Check-engine light is ON" });
    expect(f?.evidence).toContainEqual({ label: "Stored codes", value: "P0171" });
  });
});

describe("RF-MIL-DISTANCE", () => {
  it.each([
    [0, false],
    [1, true],
    [2, true],
  ])("%i km with the light on (threshold > 0) → fires: %s", (km, fires) => {
    expect(ids(clean({ withMil: { distanceKm: km, minutes: null } })).includes("RF-MIL-DISTANCE")).toBe(fires);
  });

  it("doesn't fire when the car doesn't report it, and shows miles in imperial", () => {
    expect(ids(clean({ withMil: { distanceKm: null, minutes: null } }))).not.toContain("RF-MIL-DISTANCE");
    const f = find(clean({ withMil: { distanceKm: 140, minutes: null } }), "RF-MIL-DISTANCE", { units: "imperial" });
    expect(f).toMatchObject({ severity: "medium", title: "Driven 87 miles with the light on" });
    expect(f?.evidence).toEqual([{ label: "Distance with the light on", value: "140 km (87 mi)" }]);
    expect(find(clean({ withMil: { distanceKm: 140, minutes: null } }), "RF-MIL-DISTANCE", { units: "metric" })?.title).toBe("Driven 140 km with the light on");
  });
});

describe("RF-PENDING", () => {
  it("fires for one or more pending codes", () => {
    expect(ids(clean())).not.toContain("RF-PENDING");
    const f = find(clean({ dtcs: [dtc("P0301", "pending")] }), "RF-PENDING");
    expect(f).toMatchObject({ severity: "medium", title: "Developing issue: P0301" });
    expect(f?.customerText).toBe("The car has noticed something it's still double-checking (misfire in cylinder 1).");
  });
});

describe("RF-ODO-MISMATCH", () => {
  // 2 % of 93,342 km = 1,866.84 km, which is more than 500 km.
  const user = 93342;
  const limit = THRESHOLDS.odometerPct * user;
  it.each([
    [limit - 1, false],
    [limit, false],
    [limit + 1, true],
  ])("difference %d km (limit 1,866.84) → fires: %s", (diff, fires) => {
    expect(ids(clean({ odometer: { pidKm: user + diff, userKm: user } })).includes("RF-ODO-MISMATCH")).toBe(fires);
    expect(ids(clean({ odometer: { pidKm: user - diff, userKm: user } })).includes("RF-ODO-MISMATCH")).toBe(fires);
  });

  it.each([
    [499, false],
    [500, false],
    [501, true],
  ])("small odometers use the 500 km floor: difference %i km → fires: %s", (diff, fires) => {
    expect(ids(clean({ odometer: { pidKm: 10000 + diff, userKm: 10000 } })).includes("RF-ODO-MISMATCH")).toBe(fires);
  });

  it("needs the odometer PID", () => {
    expect(ids(clean({ odometer: { pidKm: null, userKm: user } }))).not.toContain("RF-ODO-MISMATCH");
    const f = find(clean({ odometer: { pidKm: 141200, userKm: user } }), "RF-ODO-MISMATCH", { units: "metric" });
    expect(f).toMatchObject({ severity: "high", title: "Odometer mismatch" });
    expect(f?.customerText).toBe("The mileage stored in the engine computer (141,200 km) doesn't match the dashboard reading (93,342 km).");
  });
});

describe("RF-BATTERY", () => {
  const at = (v: number, engineRunning: boolean | null) => clean({ live: { moduleV: v }, engineRunning });
  it.each([
    [12.1, true],
    [12.2, false],
    [12.3, false],
  ])("engine off at %d V (threshold 12.2) → Battery low: %s", (v, fires) => {
    const f = find(at(v, false), "RF-BATTERY");
    expect(f?.title === "Battery low").toBe(fires);
  });

  it.each([
    [12.9, true],
    [13.0, false],
    [13.1, false],
  ])("running at %d V (threshold 13.0) → Not charging properly: %s", (v, fires) => {
    expect(find(at(v, true), "RF-BATTERY")?.title === "Not charging properly").toBe(fires);
  });

  it.each([
    [14.9, false],
    [15.0, false],
    [15.1, true],
  ])("running at %d V (threshold 15.0) → Over-charging: %s", (v, fires) => {
    expect(find(at(v, true), "RF-BATTERY")?.title === "Over-charging").toBe(fires);
  });

  it("falls back to the adapter voltage, and skips when the engine state is unknown", () => {
    const scan = clean({ live: {}, adapter: { version: null, protocol: null, protocolLabel: null, voltage: 11.8 }, engineRunning: false });
    expect(find(scan, "RF-BATTERY")).toMatchObject({ severity: "medium", customerText: "The battery/charging system reading was 11.8 V, outside the normal range." });
    expect(ids(at(11.0, null))).not.toContain("RF-BATTERY");
  });
});

describe("RF-NETWORK", () => {
  it("fires for any U-code, of any kind", () => {
    expect(ids(clean({ dtcs: [dtc("P0420", "stored")] }))).not.toContain("RF-NETWORK");
    expect(find(clean({ dtcs: [dtc("U0100", "pending")] }), "RF-NETWORK")).toMatchObject({ severity: "medium", title: "Network communication fault" });
  });
});

describe("RF-RECALLS", () => {
  it("0 recalls → none; 1 → singular; 2 → plural", () => {
    expect(ids(clean(), { recalls: [] })).not.toContain("RF-RECALLS");
    expect(ids(clean(), { recalls: null })).not.toContain("RF-RECALLS");
    expect(find(clean(), "RF-RECALLS", { recalls: [recall] })).toMatchObject({ severity: "info", title: "1 recall for this model" });
    const two = find(clean(), "RF-RECALLS", { recalls: [recall, recall] })!;
    expect(two.title).toBe("2 recalls for this model");
    expect(two.customerText).toContain("There are 2 safety recalls for this model and year.");
  });
});

describe("RF-SCAN-INCOMPLETE", () => {
  it("fires when the scan didn't finish, and lists what went wrong", () => {
    expect(ids(clean())).not.toContain("RF-SCAN-INCOMPLETE");
    const errors = [{ step: "live", code: "disconnected", message: "Bluetooth connection lost." }];
    const f = find(clean({ complete: false, errors }), "RF-SCAN-INCOMPLETE");
    expect(f).toMatchObject({ severity: "info", title: "Scan incomplete", customerText: "We couldn't finish every check." });
    expect(f?.evidence).toContainEqual({ label: "Problem (live)", value: "Bluetooth connection lost." });
  });
});

describe("the hero car (cleared-jetta)", () => {
  const flags = evaluate(heroScan, { units: "imperial", recalls: [recall] });

  it("opens with the permanent code and the recent reset, sorted high → info", () => {
    expect(flags.map((f) => [f.id, f.severity])).toEqual([
      ["RF-PERMANENT-ONLY", "high"],
      ["RF-CLEARED-RECENT", "high"],
      ["RF-MONITORS-INCOMPLETE", "medium"],
      ["RF-RECALLS", "info"],
    ]);
    expect(flags[1].title).toBe("Codes cleared 9 miles ago");
    expect(flags[1].evidence).toEqual([
      { label: "Distance since codes cleared", value: "15 km (9 mi)" },
      { label: "Warm-ups since cleared", value: "2" },
      { label: "Engine run time since cleared", value: "25 min" },
    ]);
  });

  it("has the §16.7 headline for dealer and customer", () => {
    expect(scanHeadline(heroScan, flags, "imperial")).toEqual({
      dealer: "Codes cleared 9 mi ago. P0420 still in permanent memory, so the fault was likely not repaired.",
      customer:
        "The car's fault memory was reset recently, which happens when codes are cleared or the battery is disconnected. The computer still remembers one problem with the exhaust's catalytic converter system. It will only forget it once the car re-tests itself and passes.",
    });
    expect(scanHeadline(heroScan, evaluate(heroScan, { units: "metric" }), "metric").dealer).toBe(
      "Codes cleared 15 km ago. P0420 still in permanent memory, so the fault was likely not repaired.",
    );
  });

  it("a clean car gets the clean-car headline", () => {
    expect(scanHeadline(clean(), [], "imperial").customer).toBe(
      "Good news: no fault codes, and every self-test has finished. This car's computer has nothing to hide.",
    );
  });
});
