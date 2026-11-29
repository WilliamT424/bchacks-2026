import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("units", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    delete process.env.UNITS;
  });

  it("converts 15 km to 9 miles in imperial mode", async () => {
    const mod = await import("../../src/lib/units");
    expect(mod.formatDistance(15)).toBe("9 miles");
  });

  it("shows km in metric mode", async () => {
    process.env.UNITS = "metric";
    const mod = await import("../../src/lib/units");
    expect(mod.formatDistance(15)).toBe("15 km");
  });

  it("rounds correctly at boundaries", async () => {
    const mod = await import("../../src/lib/units");
    // 16.0934 km = exactly 10 miles
    expect(mod.formatDistance(16.0934)).toBe("10 miles");
    // 8.0467 km = exactly 5 miles
    expect(mod.formatDistance(8.0467)).toBe("5 miles");
  });

  it("provides conversion functions", async () => {
    const mod = await import("../../src/lib/units");
    expect(mod.toMiles(16.0934)).toBeCloseTo(10, 2);
    expect(mod.toKm(10)).toBeCloseTo(16.0934, 2);
  });
});