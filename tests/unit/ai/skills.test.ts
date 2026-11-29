// @vitest-environment node
// Protects the trade-in appraisal skill (docs/ai-skill.md): every knowledge-base code has a family section,
// the loader picks the right sections for each demo scenario and eval case, the size budget holds, the
// text never carries banned words, part numbers or URLs, and any edit changes the skill version.

import { describe, expect, it } from "vitest";
import { scrubText } from "@/lib/ai/postValidate";
import { kbCodes } from "@/lib/ai/kb";
import { buildDiagnosisRequest } from "@/lib/ai/request";
import {
  assembleSkill,
  computeSkillVersion,
  diagnosisContext,
  diagnosisSkill,
  FAMILIES,
  familyForCode,
  familySections,
  readSkillFiles,
  renderSkillText,
  SKILL_BUDGET,
  SKILL_FILES,
  skillVersion,
  systemChars,
  type SkillTask,
} from "@/lib/ai/skills/load";
import { DEMO_SCENARIO_IDS, getDemoScenario } from "@/lib/demo";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { evaluate } from "@/lib/rules/redflags";
import { evalCases } from "../../../scripts/eval-ai-cases";
import { makeAppraisal } from "../../helpers/fixtures";

const files = readSkillFiles();
const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");

function demoRequest(id: string, region = "US") {
  const scan = getDemoScenario(id)?.scan;
  if (!scan) return null;
  return buildDiagnosisRequest(makeAppraisal({ scan, region, scenarioId: id, redFlags: evaluate(scan, { units: "imperial", recalls: [] }) }));
}

const ids = (req: Parameters<typeof diagnosisSkill>[0]) => diagnosisSkill(req).sections.map((s) => s.id);

describe("skill files", () => {
  it("has SKILL.md frontmatter with a name and a description", () => {
    const m = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(files["SKILL.md"]);
    expect(m?.[1]).toBe("trade-in-appraisal");
    expect(m?.[2].length).toBeGreaterThan(40);
  });

  it("never contains a banned word, in the raw files or the rendered text", () => {
    for (const f of SKILL_FILES) {
      expect(files[f], f).not.toMatch(BANNED);
    }
    // The wording guide names them only through the placeholder, filled from the copy deck.
    expect(renderSkillText(files["reference/wording.md"])).toContain(BANNED_WORDS.join(", "));
  });

  it("sends no part numbers or URLs to the model (sources stay in comments)", () => {
    for (const f of SKILL_FILES) {
      const rendered = renderSkillText(files[f]).replace(BANNED_WORDS.join(", "), "");
      expect(scrubText(rendered).removed, f).toEqual([]);
      expect(rendered, f).not.toMatch(/<!--|-->|\{\{/);
    }
  });

  it("cites a source in every reference file that makes factual claims", () => {
    for (const f of ["reference/obd-semantics.md", "reference/canada.md", "reference/dtc-families.md"] as const) {
      expect(files[f], f).toMatch(/<!--[\s\S]*(Source|SAE J)/);
    }
    // Canada notes need real links for each claim.
    expect(files["reference/canada.md"]).toMatch(/news\.gov\.bc\.ca/);
    expect(files["reference/canada.md"]).toMatch(/ero\.ontario\.ca/);
  });
});

describe("code families", () => {
  it("maps every knowledge-base code to a family with a section", () => {
    const sections = familySections();
    for (const code of kbCodes()) {
      const family = familyForCode(code);
      expect(family, code).not.toBeNull();
      expect(sections[family!], code).toBeDefined();
    }
  });

  it("has exactly one section per family, plus reading-codes", () => {
    expect(Object.keys(familySections()).sort()).toEqual([...FAMILIES, "reading-codes"].sort());
  });

  it.each([
    ["P0420", "catalyst-o2"],
    ["P0141", "catalyst-o2"],
    ["P0301", "misfire"],
    ["P0300", "misfire"],
    ["P0171", "fuel-air"],
    ["P0442", "evap"],
    ["P0128", "cooling"],
    ["P0700", "transmission"],
    ["U0100", "network"],
    ["P0562", "charging"],
    ["p0420", "catalyst-o2"],
    ["P1234", null],
    ["B1000", null],
    ["C0035", null],
  ])("%s → %s", (code, family) => {
    expect(familyForCode(code)).toBe(family);
  });
});

describe("selection for the demo scenarios", () => {
  it("hero cleared-jetta: reset semantics, catalyst section, evidence and impact", () => {
    const req = demoRequest("cleared-jetta")!;
    expect(diagnosisContext(req)).toMatchObject({ recentReset: true, monitorsIncomplete: true, permanentCodes: true, codes: ["P0420"] });
    expect(ids(req)).toEqual(["obd-semantics", "reading-codes", "family:catalyst-o2", "evidence", "appraisal-impact"]);
  });

  it("misfire-f150: misfire only", () => {
    expect(ids(demoRequest("misfire-f150")!)).toEqual(expect.arrayContaining(["reading-codes", "family:misfire", "evidence"]));
    expect(ids(demoRequest("misfire-f150")!)).not.toContain("family:catalyst-o2");
  });

  it("clean-civic: no code sections at all", () => {
    const sections = ids(demoRequest("clean-civic")!);
    expect(sections.filter((s) => s.startsWith("family:") || s === "reading-codes" || s === "evidence")).toEqual([]);
  });

  it("adds the Canadian notes only for a CA region", () => {
    expect(ids(demoRequest("cleared-jetta", "CA-BC")!)).toContain("canada");
    expect(ids(demoRequest("cleared-jetta", "US-CA")!)).not.toContain("canada");
  });

  it.each(DEMO_SCENARIO_IDS.filter((id) => getDemoScenario(id)?.scan))("%s stays within the size budget", (id) => {
    const skill = diagnosisSkill(demoRequest(id, "CA-BC")!);
    expect(skill.core.length).toBeLessThanOrEqual(SKILL_BUDGET.coreChars);
    expect(systemChars(skill)).toBeLessThanOrEqual(SKILL_BUDGET.totalChars);
  });

  it.each(DEMO_SCENARIO_IDS.filter((id) => getDemoScenario(id)?.scan))("%s assembles a stable prompt", (id) => {
    const skill = diagnosisSkill(demoRequest(id)!);
    expect({ sections: skill.sections, chars: systemChars(skill) }).toMatchSnapshot();
  });

  it("puts the cache breakpoint on the stable core only", () => {
    const skill = diagnosisSkill(demoRequest("cleared-jetta")!);
    expect(skill.system).toHaveLength(2);
    expect(skill.system[0]).toMatchObject({ type: "text", cache_control: { type: "ephemeral" } });
    expect(skill.system[1].cache_control).toBeUndefined();
    // The core is the same for every scan, so it can be reused from the cache.
    expect(diagnosisSkill(demoRequest("lean-camry")!).system[0].text).toBe(skill.system[0].text);
  });

  it("matches the full hero prompt snapshot", () => {
    const skill = diagnosisSkill(demoRequest("cleared-jetta")!);
    expect(skill.system.map((b) => b.text).join("\n\n=== block ===\n\n")).toMatchSnapshot();
  });
});

describe("selection for the eval cases", () => {
  const expected: Record<number, string[]> = {
    1: ["family:catalyst-o2"],
    2: ["family:misfire"],
    3: ["family:fuel-air"],
    4: ["family:evap"],
    5: ["family:cooling"],
    6: ["family:misfire"],
    7: ["family:transmission"],
    8: ["family:network"],
    9: ["family:charging"],
    10: [],
  };
  const cases = evalCases({ region: "US", units: "imperial" });

  it.each(cases.map((c, i) => [c.name, i + 1] as const))("%s", (_name, n) => {
    const sections = ids(cases[n - 1].request);
    expect(sections.filter((s) => s.startsWith("family:"))).toEqual(expected[n]);
    // Case 1 was reset recently; case 2 has a permanent P0301.
    expect(sections.includes("obd-semantics")).toBe(n === 1 || n === 2);
  });

  it("stays within the size budget for every case", () => {
    for (const c of evalCases({ region: "CA-BC", units: "metric" })) {
      expect(systemChars(diagnosisSkill(c.request)), c.name).toBeLessThanOrEqual(SKILL_BUDGET.totalChars);
    }
  });
});

describe("other tasks", () => {
  const ctx = { codes: ["P0420"], recentReset: true, monitorsIncomplete: true, permanentCodes: true, region: "US" };

  it.each<[SkillTask, string]>([
    ["diagnose", "submit_diagnosis"],
    ["explain-report", "submit_report_explanation"],
    ["narrate-drive", "submit_drive_narration"],
    ["chat", "suggest_follow_ups"],
  ])("%s carries its own output contract", (task, tool) => {
    const skill = assembleSkill(task, ctx);
    expect(skill.core).toContain(tool);
    expect(skill.core).toContain("House rules");
    expect(skill.core).toContain("Wording guide");
  });

  it("chat gets the same reference sections as diagnosis", () => {
    expect(assembleSkill("chat", ctx).sections).toEqual(assembleSkill("diagnose", ctx).sections);
  });

  it("explain-report always explains the OBD basics; narrate-drive skips evidence and impact", () => {
    expect(assembleSkill("explain-report", { ...ctx, codes: [], recentReset: false, monitorsIncomplete: false, permanentCodes: false }).sections.map((s) => s.id)).toEqual([
      "obd-semantics",
    ]);
    const narrate = assembleSkill("narrate-drive", ctx).sections.map((s) => s.id);
    expect(narrate).not.toContain("evidence");
    expect(narrate).not.toContain("appraisal-impact");
  });
});

describe("versioning", () => {
  it("is the skill name, schema and a content hash", () => {
    expect(skillVersion()).toMatch(/^trade-in-appraisal@1\+[0-9a-f]{10}$/);
    expect(computeSkillVersion(files)).toBe(skillVersion());
  });

  it("changes when any file's text changes", () => {
    for (const f of SKILL_FILES) {
      expect(computeSkillVersion({ ...files, [f]: `${files[f]} ` }), f).not.toBe(skillVersion());
    }
  });
});
