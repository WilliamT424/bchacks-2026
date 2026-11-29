// Protects the offline vehicle value estimate used when no value is entered (issue #17).
import { describe, expect, it } from "vitest";
import { estimateVehicleValue, vehicleSegment } from "@/lib/estimate/value";

const now = new Date("2026-06-01T00:00:00Z");
const jetta = { year: 2014, make: "Volkswagen", model: "Jetta", body: "Sedan/Saloon" };

describe("vehicleSegment", () => {
  it("classifies by make and body", () => {
    expect(vehicleSegment({ make: "BMW", body: "Sedan" })).toBe("luxury");
    expect(vehicleSegment({ make: "Porsche" })).toBe("premium");
    expect(vehicleSegment({ make: "Ford", body: "Pickup" })).toBe("truck-suv");
    expect(vehicleSegment({ make: "Kia", body: "Sedan" })).toBe("economy");
    expect(vehicleSegment({ make: "Volkswagen", body: "Sedan" })).toBe("mainstream");
  });
});

describe("estimateVehicleValue", () => {
  const at = (odometerKm: number, v = jetta, currency = "USD") => estimateVehicleValue({ vehicle: v, odometerKm, currency, now });

  it("gives a plausible, ordered range", () => {
    const e = at(240_000);
    expect(e.low).toBeLessThan(e.base);
    expect(e.base).toBeLessThan(e.high);
    expect(e.base).toBeGreaterThan(1_000);
    expect(e.base).toBeLessThan(15_000);
    expect(e.explanation.length).toBeGreaterThan(2);
  });

  it("values lower mileage higher and higher mileage lower", () => {
    expect(at(120_000).base).toBeGreaterThan(at(240_000).base);
    expect(at(400_000).base).toBeLessThan(at(240_000).base);
  });

  it("values newer cars higher and never goes below the floor", () => {
    expect(at(30_000, { ...jetta, year: 2025 }).base).toBeGreaterThan(at(30_000, { ...jetta, year: 2015 }).base);
    expect(at(900_000, { ...jetta, year: 1990 }).base).toBeGreaterThanOrEqual(500);
  });

  it("scales to CAD", () => {
    expect(at(240_000, jetta, "CAD").base).toBeGreaterThan(at(240_000).base);
    expect(at(240_000, jetta, "CAD").currency).toBe("CAD");
  });
});
