// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSignedPayload } from "@/lib/report/payload";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { ALWAYS_ASK, sellerQuestions } from "@/lib/rules/sellerQuestions";
import { RED_FLAG_IDS } from "@/lib/rules/types";
import { makeAppraisal } from "../../helpers/fixtures";

const hero = buildSignedPayload(makeAppraisal(), {
  reportId: "rpt_test",
  issuedAt: "2026-11-28T03:00:00.000Z",
  appVersion: "test",
  units: "imperial",
  showOffer: false,
});

const none = { redFlags: [], dtcs: { stored: [], pending: [], permanent: [] } };

describe("sellerQuestions (#54)", () => {
  it("asks the main demo car about the recent reset and P0420", () => {
    const qs = sellerQuestions(hero);
    expect(qs.some((q) => /reset recently/.test(q))).toBe(true);
    expect(qs.some((q) => q.startsWith("Code P0420 (catalytic converter efficiency below normal)"))).toBe(true);
    expect(qs.at(-1)).toBe(ALWAYS_ASK);
  });

  it("asks only for service records when nothing stood out", () => {
    expect(sellerQuestions(none)).toEqual([ALWAYS_ASK]);
  });

  it("asks once per code, even when it is stored and permanent", () => {
    const qs = sellerQuestions({ ...none, dtcs: { stored: ["P0420"], pending: [], permanent: ["P0420"] } });
    expect(qs.filter((q) => q.includes("P0420"))).toHaveLength(1);
  });

  it("uses none of the banned words for any flag or code", () => {
    const every = {
      redFlags: RED_FLAG_IDS.map((id) => ({ id, severity: "high" as const, title: "", evidence: [] })),
      dtcs: { stored: ["P0420", "P0171"], pending: ["P0301"], permanent: ["U0100"] },
    };
    const text = sellerQuestions(every).join("\n");
    for (const word of BANNED_WORDS) expect(text).not.toMatch(new RegExp(`\b${word}\b`, "i"));
  });
});
