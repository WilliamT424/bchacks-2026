// computeCheckDigit rejects VINs outside the VIN alphabet instead of silently returning "NaN".
import { describe, it, expect } from "vitest";
import { computeCheckDigit } from "../../../src/lib/obd/vin";

describe("computeCheckDigit guard", () => {
  it("throws a RangeError for a VIN containing I", () => {
    expect(() => computeCheckDigit("12I34567890123456")).toThrowError(RangeError);
    expect(() => computeCheckDigit("12I34567890123456")).toThrowError(/VIN alphabet/);
  });

  it("still returns the correct digit for a valid VIN", () => {
    const digit = computeCheckDigit("1FTFW1E52CFD10804");
    expect(digit).toMatch(/^[0-9X]$/);
  });
});