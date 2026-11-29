// A log recorded from the first real car this app scanned (Web Bluetooth, ELM327 v1.3a, 29-bit CAN). The car's
// computer answers the VIN request with zeros only. The log holds no VIN or customer details.
import { describe, expect, it } from "vitest";
import { runScan } from "@/lib/scan/orchestrator";
import { ScanResultSchema } from "@/lib/scan/types";
import { replayTransport } from "../../helpers/obdFakes";

describe("a real car with a blank VIN on 29-bit CAN", () => {
  it("decodes the recorded log the way the scan on the car did", async () => {
    const result = await runScan({ transport: replayTransport("real-blank-vin-29bit.txt"), userOdometerKm: 15000 });

    expect(ScanResultSchema.safeParse(result).success).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.adapter).toMatchObject({ version: "ELM327 v1.3a", protocol: "7", voltage: 14.4 });
    expect(result.ecus).toEqual(["18DAF10E"]);
    expect(result.vin).toEqual({ value: null, source: null, checkDigitValid: null });
    expect(result.mil).toEqual({ on: false, dtcCount: 1 });
    expect(result.dtcs).toEqual([{ code: "P219B", kind: "stored", ecu: "18DAF10E", system: "powertrain", generic: true }]);
    expect(result.sinceCleared).toMatchObject({ distanceKm: 1884, warmups: 105 });
    expect(result.withMil.distanceKm).toBe(48);
    expect(result.freezeFrame).toEqual({ dtc: "P219B", rpm: 2226, coolantC: 75, speedKph: 74, loadPct: 67 });
    expect(result.live).toMatchObject({ coolantC: 52, rpm: 865, speedKph: 0, fuelPct: 69, moduleV: 14.225 });
    expect(result.engineRunning).toBe(true);
  });
});
