// Protects the "what to ask the seller" checklist (issue #54): fixed questions from the report's red flags
// and codes, neutral wording, and a short list even for a clean car.
import { describe, expect, it } from "vitest";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { sellerQuestions } from "@/lib/rules/questions";
import { buildSignedPayload } from "@/lib/report/payload";
import { makeAppraisal } from "../../helpers/fixtures";

const opts = { reportId: "R1", issuedAt: "2026-11-28T02:00:00.000Z", appVersion: "test", units: "imperial" as const, showOffer: false };
const hero = buildSignedPayload(makeAppraisal(), opts);
const BANNED = new RegExp(`\b(${BANNED_WORDS.join("|")})\b`, "i");

describe("sellerQuestions", () => {
  it("asks the hero car about the recent reset and the P0420 code", () => {
    const qs = sellerQuestions(hero);
    const ids = qs.map((q) => q.id);
    expect(ids).toContain("cleared-recent");
    expect(ids).toContain("code-P0420");
    expect(ids).toContain("monitors");
    expect(qs.find((q) => q.id === "cleared-recent")!.text).toMatch(/9 miles ago/);
    expect(qs.find((q) => q.id === "code-P0420")!.text).toMatch(/catalytic converter.*permanent memory/);
    expect(ids.at(-1)).toBe("records");
  });

  it("asks a clean car only for the service records", () => {
    const clean = { ...hero, redFlags: [], dtcs: { stored: [], pending: [], permanent: [] }, mil: { on: false, dtcCount: 0 } };
    expect(sellerQuestions(clean).map((q) => q.id)).toEqual(["records"]);
  });

  it("names each code once, in the configured units, with no banned words", () => {
    const facts = { ...hero, units: "metric" as const, dtcs: { stored: ["P0171"], pending: ["P0171"], permanent: ["P0420"] } };
    const qs = sellerQuestions(facts);
    expect(qs.filter((q) => q.id === "code-P0171")).toHaveLength(1);
    expect(qs.find((q) => q.id === "cleared-recent")!.text).toMatch(/15 km ago/);
    for (const q of qs) expect(q.text).not.toMatch(BANNED);
  });
});
