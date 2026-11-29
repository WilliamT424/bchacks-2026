import { describe, it, expect } from "vitest";

import {
  KNOWN_DTC_CODES,
  isKnownDtc,
  lookupDtc,
  normalizeDtcCode,
} from "../../../src/lib/rules/dtc";

const REQUIRED = [
  "P0420",
  "P0300",
  "P0171",
  "P0455",
  "P0128",
  "P0456",
  "P0442",
  "P0113",
  "P0121",
];

describe("normalizeDtcCode", () => {
  it("uppercases and trims input", () => {
    expect(normalizeDtcCode("p0420")).toBe("P0420");
    expect(normalizeDtcCode("  p0300 ")).toBe("P0300");
  });

  it("returns an empty string for blank input", () => {
    expect(normalizeDtcCode("   ")).toBe("");
  });
});

describe("lookupDtc", () => {
  it.each(REQUIRED)("%s is present in the knowledge base", (code) => {
    const entry = lookupDtc(code);
    expect(entry).not.toBeNull();
    expect(entry?.code).toBe(code);
  });

  it("is case-insensitive and tolerant of surrounding whitespace", () => {
    expect(lookupDtc("p0420")?.name).toBe(lookupDtc("P0420")?.name);
    expect(lookupDtc(" p0300 ")?.code).toBe("P0300");
  });

  it("returns null for unknown codes", () => {
    expect(lookupDtc("P9999")).toBeNull();
    expect(lookupDtc("XYZ12")).toBeNull();
  });

  it("returns null for empty or whitespace-only input", () => {
    expect(lookupDtc("")).toBeNull();
    expect(lookupDtc("   ")).toBeNull();
  });

  it("entries carry a valid severity, cost range and labor estimate", () => {
    for (const code of REQUIRED) {
      const entry = lookupDtc(code);
      expect(entry).not.toBeNull();
      expect(["low", "medium", "high"]).toContain(entry?.severity);
      expect(entry?.estimatedCostRangeUsd.min).toBeGreaterThan(0);
      expect(entry?.estimatedCostRangeUsd.max)
        .toBeGreaterThanOrEqual(entry?.estimatedCostRangeUsd.min ?? 0);
      expect(entry?.laborMinutes).toBeGreaterThan(0);
    }
  });

  it("entries carry non-empty causes, fixes and parts", () => {
    for (const code of REQUIRED) {
      const entry = lookupDtc(code);
      expect(entry?.commonCauses.length).toBeGreaterThan(0);
      expect(entry?.typicalFixes.length).toBeGreaterThan(0);
      expect(entry?.parts.length).toBeGreaterThan(0);
      for (const part of entry?.parts ?? []) {
        expect(part.name.length).toBeGreaterThan(0);
        expect(part.partNumber.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("isKnownDtc", () => {
  it("matches lookupDtc results", () => {
    for (const code of REQUIRED) {
      expect(isKnownDtc(code)).toBe(true);
    }
    expect(isKnownDtc("P9999")).toBe(false);
    expect(isKnownDtc("")).toBe(false);
  });
});

describe("KNOWN_DTC_CODES", () => {
  it("contains every required code exactly once, sorted", () => {
    for (const code of REQUIRED) {
      expect(KNOWN_DTC_CODES).toContain(code);
    }
    const unique = [...new Set(KNOWN_DTC_CODES)];
    expect(unique.length).toBe(KNOWN_DTC_CODES.length);
    expect([...KNOWN_DTC_CODES].sort()).toEqual([...KNOWN_DTC_CODES]);
  });
});
