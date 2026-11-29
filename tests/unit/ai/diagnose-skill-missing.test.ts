// @vitest-environment node
// If the skill files can't be read (a deploy that left them out), diagnosis keeps working on the v2 prompt.

import { describe, expect, it, vi } from "vitest";
import { diagnosisPrompt } from "@/lib/ai/diagnose";
import { DIAGNOSE_PROMPT_VERSION, DIAGNOSE_SYSTEM_PROMPT } from "@/lib/ai/prompts/diagnose.system";
import { buildDiagnosisRequest } from "@/lib/ai/request";
import { makeAppraisal } from "../../helpers/fixtures";

vi.mock("@/lib/ai/skills/load", () => ({
  diagnosisSkill: () => {
    throw new Error("ENOENT: SKILL.md");
  },
}));

describe("missing skill files", () => {
  it("falls back to the v2 prompt and says so in the log", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const prompt = diagnosisPrompt(buildDiagnosisRequest(makeAppraisal()), true);
    expect(prompt).toEqual({ version: DIAGNOSE_PROMPT_VERSION, system: DIAGNOSE_SYSTEM_PROMPT });
    expect(warn.mock.calls[0][0]).toContain("appraisal skill unavailable");
  });
});
