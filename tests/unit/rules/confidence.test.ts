// Protects Trade-in Confidence (PLAN.md §11): Low on any high flag, Medium on any medium flag or stored
// code, High otherwise, always with the top 2 reasons; an unfinished scan never reads as High.

import { describe, expect, it } from "vitest";
import { confidenceForScan, tradeInConfidence } from "@/lib/rules/confidence";
import { evaluate } from "@/lib/rules/redflags";
import type { RedFlag } from "@/lib/rules/types";
import { heroScan } from "../../helpers/fixtures";

const f = (id: string, severity: RedFlag["severity"], title = id) => ({ id, severity, title });
const done = { storedCodes: [], scanComplete: true };

describe("tradeInConfidence", () => {
  it("High with no codes and no flags, and says why", () => {
    expect(tradeInConfidence([], done)).toEqual({
      level: "high",
      label: "High",
      why: ["No trouble codes in the car's memory", "Every self-test has finished"],
    });
  });

  it("info flags keep it High; an unfinished self-test becomes the second reason", () => {
    const c = tradeInConfidence([f("RF-RECALLS", "info", "1 recall for this model"), f("RF-MONITORS-INCOMPLETE", "info", "1 self-test not finished")], done);
    expect(c).toEqual({ level: "high", label: "High", why: ["No trouble codes in the car's memory", "1 self-test not finished"] });
  });

  it("Medium on a medium flag or a stored code", () => {
    expect(tradeInConfidence([f("RF-PENDING", "medium", "Developing issue: P0301")], done)).toMatchObject({ level: "medium", why: ["Developing issue: P0301"] });
    expect(tradeInConfidence([], { storedCodes: ["P0442", "P0442"], scanComplete: true })).toMatchObject({
      level: "medium",
      why: ["1 stored trouble code: P0442"],
    });
  });

  it("Low on any high flag; the why lists high flags first, at most 2", () => {
    const c = tradeInConfidence([f("RF-RECALLS", "info"), f("RF-MIL-DISTANCE", "medium", "Driven 87 miles with the light on"), f("RF-MIL-ON", "high", "Check-engine light is ON"), f("RF-PENDING", "medium")], {
      storedCodes: ["P0301"],
      scanComplete: true,
    });
    expect(c).toEqual({ level: "low", label: "Low", why: ["Check-engine light is ON", "Driven 87 miles with the light on"] });
  });

  it("an incomplete scan is capped at Medium", () => {
    const c = tradeInConfidence([f("RF-SCAN-INCOMPLETE", "info", "Scan incomplete")], { storedCodes: [], scanComplete: false });
    expect(c).toEqual({ level: "medium", label: "Medium", why: ["Scan incomplete, so some checks are missing"] });
    // ...but it never raises Low.
    expect(tradeInConfidence([f("RF-MIL-ON", "high")], { storedCodes: [], scanComplete: false }).level).toBe("low");
  });
});

describe("confidenceForScan", () => {
  it("the hero car is Low because of the permanent code and the recent reset", () => {
    expect(confidenceForScan(heroScan, evaluate(heroScan))).toEqual({
      level: "low",
      label: "Low",
      why: ["Hidden fault: P0420 still in memory", "Codes cleared 9 miles ago"],
    });
  });
});
