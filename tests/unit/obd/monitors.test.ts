// Monitor status, mode 01 PID 01 (PLAN.md §8.8, §20.3).
import { describe, it, expect } from "vitest";
import { decodeMonitorStatus, incompleteNonContinuous } from "../../../src/lib/obd/monitors";
import { MalformedResponseError } from "../../../src/lib/obd/errors";

describe("decodeMonitorStatus", () => {
  it("decodes the hero 0101 bytes 00 07 65 25", () => {
    const report = decodeMonitorStatus([0x00, 0x07, 0x65, 0x25]);
    expect(report.mil).toBe(false);
    expect(report.dtcCount).toBe(0);
    expect(report.ignition).toBe("spark");
    expect(report.monitors).toEqual({
      misfire: { state: "complete", continuous: true },
      fuelSystem: { state: "complete", continuous: true },
      components: { state: "complete", continuous: true },
      catalyst: { state: "incomplete", continuous: false },
      heatedCatalyst: { state: "unsupported", continuous: false },
      evap: { state: "incomplete", continuous: false },
      secondaryAir: { state: "unsupported", continuous: false },
      acRefrigerant: { state: "unsupported", continuous: false },
      o2Sensor: { state: "incomplete", continuous: false },
      o2Heater: { state: "complete", continuous: false },
      egrVvt: { state: "unsupported", continuous: false },
    });
    expect(incompleteNonContinuous(report.monitors)).toEqual(["catalyst", "evap", "o2Sensor"]);
  });

  it("reads the MIL and the code count from byte A", () => {
    const report = decodeMonitorStatus([0x82, 0x07, 0x65, 0x04]);
    expect(report.mil).toBe(true);
    expect(report.dtcCount).toBe(2);
    expect(report.monitors.evap?.state).toBe("incomplete");
    expect(report.monitors.catalyst?.state).toBe("complete");
  });

  it("marks an incomplete continuous monitor", () => {
    const report = decodeMonitorStatus([0x00, 0x17, 0x00, 0x00]);
    expect(report.monitors.misfire).toEqual({ state: "incomplete", continuous: true });
    expect(incompleteNonContinuous(report.monitors)).toEqual([]);
  });

  it("decodes a diesel (compression ignition) car with its own monitor set", () => {
    // B: compression bit 3 + misfire/fuel/components available. C: NMHC, NOx, boost, exhaust sensor, PM filter, EGR.
    // D: NOx/SCR and PM filter incomplete.
    const report = decodeMonitorStatus([0x00, 0x0f, 0xeb, 0x42]);
    expect(report.ignition).toBe("compression");
    expect(report.monitors).toEqual({
      misfire: { state: "complete", continuous: true },
      fuelSystem: { state: "complete", continuous: true },
      components: { state: "complete", continuous: true },
      nmhcCatalyst: { state: "complete", continuous: false },
      noxScr: { state: "incomplete", continuous: false },
      boostPressure: { state: "complete", continuous: false },
      exhaustGasSensor: { state: "complete", continuous: false },
      pmFilter: { state: "incomplete", continuous: false },
      egrVvt: { state: "complete", continuous: false },
    });
    expect(report.monitors.catalyst).toBeUndefined();
  });

  it("needs four bytes", () => {
    expect(() => decodeMonitorStatus([0, 0, 0])).toThrow(MalformedResponseError);
  });
});
