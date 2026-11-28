// @vitest-environment node
// Protects the §13.4 post-validation rules: each violation type is caught and fixed or reported.

import { describe, expect, it } from "vitest";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import { looksLikePartNumber, postValidate, rescanNote, scrubText } from "@/lib/ai/postValidate";
import { buildDiagnosisRequest } from "@/lib/ai/request";
import { DiagnosisSchema, type Diagnosis, type DiagnosisRequest } from "@/lib/ai/schemas";
import { heroRedFlags, makeAppraisal } from "../../helpers/fixtures";

const hero: Diagnosis = DiagnosisSchema.parse(heroFixture);
const heroRequest: DiagnosisRequest = buildDiagnosisRequest(makeAppraisal());

function clone(d: Diagnosis): Diagnosis {
  return structuredClone(d);
}

describe("fixtures", () => {
  it("the hero diagnosis fixture validates and passes post-validation untouched", () => {
    const result = postValidate(hero, heroRequest);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.diagnosis).toEqual(hero);
  });
});

describe("rule 1: one finding per unique input code", () => {
  it("reports a missing code as an error", () => {
    const d = { ...clone(hero), findings: [] };
    expect(postValidate(d, heroRequest).errors[0]).toContain("P0420");
  });

  it("merges duplicate findings and takes kinds from the scan", () => {
    const d = clone(hero);
    d.findings.push({ ...clone(hero).findings[0], kinds: ["stored"] });
    const request: DiagnosisRequest = {
      ...heroRequest,
      dtcs: [
        { code: "P0420", kind: "permanent" },
        { code: "P0420", kind: "pending" },
      ],
    };
    const result = postValidate(d, request);
    expect(result.errors).toEqual([]);
    expect(result.diagnosis.findings).toHaveLength(1);
    expect(result.diagnosis.findings[0].kinds).toEqual(["pending", "permanent"]);
    expect(new Set(result.diagnosis.findings[0].causes.map((c) => c.id)).size).toBe(result.diagnosis.findings[0].causes.length);
  });

  it("drops findings for codes that aren't in the scan", () => {
    const d = clone(hero);
    d.findings.push({ ...clone(hero).findings[0], code: "P0300" });
    const result = postValidate(d, heroRequest);
    expect(result.diagnosis.findings.map((f) => f.code)).toEqual(["P0420"]);
    expect(result.warnings.join()).toContain("P0300");
  });
});

describe("rules 2 and 3: labor hours and cause order", () => {
  it("swaps low/high labor and sorts causes high → medium → low", () => {
    const d = clone(hero);
    d.findings[0].causes.reverse();
    d.findings[0].causes[0].laborHours = { low: 3, high: 1 };
    const result = postValidate(d, heroRequest);
    const causes = result.diagnosis.findings[0].causes;
    expect(causes.map((c) => c.likelihood)).toEqual(["high", "medium", "low"]);
    expect(causes.every((c) => c.laborHours.low <= c.laborHours.high)).toBe(true);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe("rule 4: no URLs or part numbers in diagnosis text", () => {
  it("strips 06K-131-701-AB-style tokens and URLs", () => {
    expect(scrubText("Replace with OEM 06K-131-701-AB today").text).toBe("Replace with OEM today");
    expect(scrubText("See https://example.com/cat?x=1 for details").text).toBe("See for details");
    expect(scrubText("Order FX-06K131701 now").removed).toEqual(["FX-06K131701"]);
  });

  it("keeps ordinary technical words", () => {
    for (const token of ["50-mile", "4-cylinder", "P0420", "2500rpm", "12-volt", "Bank1", "1850"]) {
      expect(looksLikePartNumber(token), token).toBe(false);
    }
    const text = "Re-scan after a 50-mile drive; P0420 at 2500 rpm on the 1.8T engine.";
    expect(scrubText(text).text).toBe(text);
  });

  it("scrubs every text field of the diagnosis and warns", () => {
    const d = clone(hero);
    d.findings[0].causes[0].repair = "Replace catalytic converter 1K0-254-502-BX";
    d.summaryForDealer = "Get it at www.parts.example.com";
    const result = postValidate(d, heroRequest);
    expect(result.diagnosis.findings[0].causes[0].repair).toBe("Replace catalytic converter");
    expect(result.diagnosis.summaryForDealer).toBe("Get it at");
    expect(result.warnings.join()).toContain("1K0-254-502-BX");
  });
});

describe("rule 5: re-scan advice after a recent reset", () => {
  const empty: Diagnosis = {
    summaryForDealer: "No codes.",
    summaryForCustomer: "Good news.",
    findings: [],
    generalNotes: [],
    disclaimer: "Based on read-only scan data.",
  };
  const noCodes: DiagnosisRequest = { ...heroRequest, dtcs: [] };

  it("adds the note when no codes but RF-CLEARED-RECENT fired", () => {
    const result = postValidate(empty, noCodes);
    expect(result.diagnosis.generalNotes).toEqual([rescanNote("imperial")]);
    expect(postValidate(empty, { ...noCodes, units: "metric" }).diagnosis.generalNotes).toEqual([
      "Re-scan after an 80 km mixed drive so the unfinished self-tests can complete.",
    ]);
  });

  it("doesn't add it twice, or when the flag didn't fire", () => {
    const already = { ...empty, generalNotes: ["Please rescan after driving."] };
    expect(postValidate(already, noCodes).diagnosis.generalNotes).toHaveLength(1);
    const notCleared = { ...noCodes, redFlags: heroRedFlags.filter((r) => r.id !== "RF-CLEARED-RECENT") };
    expect(postValidate(empty, notCleared).diagnosis.generalNotes).toEqual([]);
  });
});
