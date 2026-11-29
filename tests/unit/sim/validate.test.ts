// Runtime validation for scenario adapter and value ranges (PLAN.md §7.3).
// Catches malformed fixtures before the mock transport consumes them.

import { describe, it, expect } from "vitest";
import type { Scenario, ScenarioEcu } from "@/lib/sim/scenario";
import { validateScenario } from "@/lib/sim/validate";

/** A minimal ECU that passes all checks. */
function makeEcu(overrides?: Partial<ScenarioEcu>): ScenarioEcu {
  return {
    id: "7E8",
    supportedPids: ["01", "03", "04"],
    supportsPermanent: true,
    mil: false,
    ignition: "spark",
    stored: [],
    pending: [],
    permanent: [],
    monitors: { misfire: "complete" },
    values: {
      loadPct: 20,
      coolantC: 83,
      rpm: 680,
      speedKph: 0,
      runtimeS: 412,
      fuelPct: 55,
      throttlePct: 10,
      mafGs: 0.5,
      moduleV: 14.09,
    },
    ...overrides,
  };
}

/** A minimal valid scenario mirroring the cleared-jetta shape. */
function makeScenario(overrides?: Partial<Scenario>): Scenario {
  return {
    id: "test-scenario",
    title: "Test",
    description: "Validation test scenario",
    adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.1 },
    vehicle: { vin: "3VWD17AJ9EM359623", userOdometerKm: 180890, engineRunning: true },
    ecus: [makeEcu()],
    fixtures: { vpic: "test", recalls: "test", diagnosis: "test", parts: "test" },
    ...overrides,
  };
}

describe("validateScenario", () => {
  it("returns [] for a valid scenario (cleared-jetta shape)", () => {
    expect(validateScenario(makeScenario())).toEqual([]);
  });

  it("flags latencyMs [500, 100] at adapter.behavior.latencyMs", () => {
    const s = makeScenario({
      adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.1, behavior: { latencyMs: [500, 100] } },
    });
    const errors = validateScenario(s);
    expect(errors).toHaveLength(1);
    expect(errors[0].path).toBe("adapter.behavior.latencyMs");
  });

  it("flags disconnectAfterCommands: 0", () => {
    const s = makeScenario({
      adapter: { version: "ELM327 v1.5", protocol: "6", voltage: 14.1, behavior: { disconnectAfterCommands: 0 } },
    });
    const errors = validateScenario(s);
    expect(errors).toHaveLength(1);
    expect(errors[0].path).toBe("adapter.behavior.disconnectAfterCommands");
  });

  it("flags fuelPct: 150 at values.fuelPct", () => {
    const s = makeScenario({ ecus: [makeEcu({ values: { fuelPct: 150 } })] });
    const errors = validateScenario(s);
    expect(errors).toHaveLength(1);
    expect(errors[0].path).toBe("values.fuelPct");
  });

  it("flags a non-hex supportedPids entry, naming the bad entry", () => {
    const s = makeScenario({ ecus: [makeEcu({ supportedPids: ["01", "XYZ"] })] });
    const errors = validateScenario(s);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toContain("XYZ");
  });

  it("returns [] when all validated fields are omitted (empty values, no behavior)", () => {
    const s = makeScenario({ ecus: [makeEcu({ values: {} })] });
    expect(validateScenario(s)).toEqual([]);
  });
});