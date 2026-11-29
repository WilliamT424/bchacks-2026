// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ReportExplanationSchema } from "@/lib/ai/explainReport";
import { fitDiagnosisInput, fitExplanationInput, fitNarrationInput, shorten } from "@/lib/ai/fit";
import { DriveNarrationSchema } from "@/lib/ai/narrateDrive";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import { DiagnosisSchema } from "@/lib/ai/schemas";

const long = (n: number) => "word ".repeat(Math.ceil(n / 5)).slice(0, n);

describe("fitDiagnosisInput", () => {
  it("turns a slightly over-long answer into a valid one instead of rejecting it", () => {
    const base = DiagnosisSchema.parse((heroFixture as { diagnosis?: unknown }).diagnosis ?? heroFixture);
    const cause = base.findings[0].causes[0];
    const overLong = {
      ...base,
      summaryForCustomer: long(700),
      findings: [
        {
          ...base.findings[0],
          code: " p0420",
          plainEnglish: long(650),
          causes: [{ ...cause, title: long(95), why: long(520), confirmBy: [long(250), "b", "c", "d", "e"], laborHours: { low: -1, high: 55 } }],
        },
      ],
      generalNotes: ["1", "2", "3", "4", "5", "6"],
    };
    expect(DiagnosisSchema.safeParse(overLong).success).toBe(false);

    const fitted = DiagnosisSchema.safeParse(fitDiagnosisInput(overLong));
    expect(fitted.success).toBe(true);
    if (!fitted.success) return;
    const f = fitted.data.findings[0];
    expect(f.code).toBe("P0420");
    expect(f.plainEnglish.length).toBeLessThanOrEqual(500);
    expect(f.causes[0].confirmBy).toHaveLength(4);
    expect(f.causes[0].laborHours).toEqual({ low: 0, high: 40 });
    expect(fitted.data.generalNotes).toHaveLength(5);
  });

  it("leaves structural problems for validation to catch", () => {
    expect(DiagnosisSchema.safeParse(fitDiagnosisInput({ findings: "nope" })).success).toBe(false);
  });

  it("shortens at a word boundary and marks the cut", () => {
    const out = shorten("the catalytic converter is worn out", 20) as string;
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out.endsWith("…")).toBe(true);
    expect(shorten("short", 20)).toBe("short");
  });
});

describe("explanation and narration inputs", () => {
  it("trims an over-long explanation to its limits instead of failing it", () => {
    const long = "word ".repeat(200);
    const fitted = fitExplanationInput({ summary: long, points: Array(6).fill(long), askTheSeller: Array(5).fill(long) });
    const parsed = ReportExplanationSchema.safeParse(fitted);
    expect(parsed.success).toBe(true);
    expect(parsed.data!.points).toHaveLength(4);
    expect(parsed.data!.askTheSeller).toHaveLength(3);
    expect(parsed.data!.summary.endsWith("…")).toBe(true);
  });

  it("trims an over-long narration, keeping finding ids", () => {
    const long = "word ".repeat(200);
    const fitted = fitNarrationInput({ summary: long, points: [{ findingId: "DRIVE-WARMUP", text: long }], nextSteps: Array(5).fill("Re-scan.") });
    const parsed = DriveNarrationSchema.safeParse(fitted);
    expect(parsed.success).toBe(true);
    expect(parsed.data!.points[0].findingId).toBe("DRIVE-WARMUP");
    expect(parsed.data!.nextSteps).toHaveLength(3);
  });

  it("still lets zod reject the wrong shape", () => {
    expect(ReportExplanationSchema.safeParse(fitExplanationInput({ summary: 3, points: "x" })).success).toBe(false);
  });
});
