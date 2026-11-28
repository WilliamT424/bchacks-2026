// @vitest-environment node
// Protects the trouble-code knowledge base: every Appendix A code exists with a description.

import { describe, expect, it } from "vitest";
import { kbCodes, kbLookup } from "@/lib/ai/kb";

const APPENDIX_A = [
  "P0010", "P0011", "P0016", "P0087", "P0101", "P0102", "P0113", "P0117", "P0118", "P0121", "P0128",
  "P0131", "P0133", "P0135", "P0141", "P0171", "P0172", "P0174", "P0175", "P0300",
  "P0301", "P0302", "P0303", "P0304", "P0305", "P0306", "P0307", "P0308",
  "P0325", "P0335", "P0340", "P0401", "P0411", "P0420", "P0430", "P0440", "P0441", "P0442", "P0446",
  "P0455", "P0456", "P0500", "P0505", "P0506", "P0507", "P0562", "P0563", "P0606", "P0700", "P0715",
  "P0740", "P0741", "U0100", "U0101", "U0121",
];

describe("kb/dtc.json", () => {
  it("has every Appendix A code with a description and common causes", () => {
    for (const code of APPENDIX_A) {
      const entry = kbLookup(code);
      expect(entry, code).toBeDefined();
      expect(entry?.description.length, code).toBeGreaterThan(0);
      expect(entry?.commonCauses.length, code).toBeGreaterThan(0);
    }
    expect(kbCodes()).toHaveLength(APPENDIX_A.length);
  });

  it("keeps the hero code's wording and urgency", () => {
    expect(kbLookup("p0420")).toMatchObject({
      description: "Catalyst System Efficiency Below Threshold (Bank 1)",
      system: "emissions",
      urgency: "monitor",
    });
    expect(kbLookup("P1234")).toBeUndefined();
  });
});
