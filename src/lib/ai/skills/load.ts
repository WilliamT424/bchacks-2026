// Trade-in appraisal skill loader (docs/ai-skill.md). The skill is a folder of Markdown files in Anthropic's
// SKILL.md layout (src/lib/ai/skills/trade-in-appraisal). For each request it picks the always-on core
// (SKILL.md, the wording guide, the task contract) and only the reference sections the scan needs, and
// returns them as system-prompt blocks: the stable core first with a cache breakpoint, then the selection.
// Pure apart from reading the files once; deterministic for a given request.
import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { BANNED_WORDS } from "../../rules/copy";
import type { DiagnosisRequest } from "../schemas";

export const SKILL_NAME = "trade-in-appraisal";
// Bump on a structural change (new task, new selection rule). Text edits change the hash on their own.
export const SKILL_SCHEMA = 1;

// Size budget (characters of assembled system prompt). tests/unit/ai/skills.test.ts holds every demo scenario
// and eval case under it. Roughly 4 characters per token.
export const SKILL_BUDGET = { coreChars: 12_000, totalChars: 30_000 } as const;

export type SkillTask = "diagnose" | "explain-report" | "narrate-drive" | "chat";

export const FAMILIES = [
  "catalyst-o2",
  "misfire",
  "fuel-air",
  "evap",
  "cooling",
  "egr-air",
  "engine-sensors",
  "idle",
  "charging",
  "computer",
  "transmission",
  "network",
] as const;
export type Family = (typeof FAMILIES)[number];

// Generic P0 code ranges per family (SAE J2012 groups). Manufacturer codes (P1xxx etc.), B and C codes get
// only the "reading-codes" section.
const P0_RANGES: Array<[number, number, Family]> = [
  [0x010, 0x025, "engine-sensors"],
  [0x087, 0x093, "fuel-air"],
  [0x100, 0x109, "fuel-air"],
  [0x110, 0x114, "engine-sensors"],
  [0x115, 0x119, "cooling"],
  [0x120, 0x124, "engine-sensors"],
  [0x125, 0x128, "cooling"],
  [0x130, 0x167, "catalyst-o2"],
  [0x170, 0x179, "fuel-air"],
  [0x300, 0x312, "misfire"],
  [0x325, 0x349, "engine-sensors"],
  [0x400, 0x419, "egr-air"],
  [0x420, 0x439, "catalyst-o2"],
  [0x440, 0x459, "evap"],
  [0x500, 0x503, "engine-sensors"],
  [0x505, 0x509, "idle"],
  [0x560, 0x563, "charging"],
  [0x600, 0x619, "computer"],
  [0x700, 0x9ff, "transmission"],
];

export function familyForCode(raw: string): Family | null {
  const code = raw.toUpperCase();
  if (/^U[0-3][0-9A-F]{3}$/.test(code)) return "network";
  const m = /^P0([0-9A-F]{3})$/.exec(code);
  if (!m) return null;
  // Codes are hex-like strings; compare the three characters as a number in the same base so ranges sort.
  const n = parseInt(m[1], 16);
  for (const [lo, hi, family] of P0_RANGES) {
    if (n >= lo && n <= hi) return family;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Files

const SKILL_DIR = path.join(process.cwd(), "src", "lib", "ai", "skills", SKILL_NAME);

export const SKILL_FILES = [
  "SKILL.md",
  "reference/wording.md",
  "reference/obd-semantics.md",
  "reference/dtc-families.md",
  "reference/evidence.md",
  "reference/appraisal-impact.md",
  "reference/canada.md",
  "tasks/diagnose.md",
  "tasks/explain-report.md",
  "tasks/narrate-drive.md",
  "tasks/chat.md",
] as const;
export type SkillFile = (typeof SKILL_FILES)[number];

let rawFiles: Record<SkillFile, string> | null = null;

export function readSkillFiles(): Record<SkillFile, string> {
  rawFiles ??= Object.fromEntries(SKILL_FILES.map((f) => [f, fs.readFileSync(path.join(SKILL_DIR, f), "utf8")])) as Record<
    SkillFile,
    string
  >;
  return rawFiles;
}

// What the model sees: no frontmatter, no HTML comments (source notes), banned words filled in from the copy
// deck, runs of blank lines collapsed.
export function renderSkillText(text: string): string {
  return text
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\{\{BANNED_WORDS\}\}/g, BANNED_WORDS.join(", "))
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The skill's version: schema number plus a hash of every file, so any text edit invalidates cached answers.
export function computeSkillVersion(files: Record<SkillFile, string>): string {
  const hash = createHash("sha256");
  for (const f of SKILL_FILES) hash.update(`${f}\n${files[f]}\n`);
  return `${SKILL_NAME}@${SKILL_SCHEMA}+${hash.digest("hex").slice(0, 10)}`;
}

let version: string | null = null;
export function skillVersion(): string {
  version ??= computeSkillVersion(readSkillFiles());
  return version;
}

// Splits dtc-families.md into its "## <id>: <title>" sections.
export function familySections(): Record<string, string> {
  const text = readSkillFiles()["reference/dtc-families.md"];
  const out: Record<string, string> = {};
  const parts = text.split(/^(?=## )/m);
  for (const part of parts) {
    const m = /^## ([a-z0-9-]+):/.exec(part);
    if (m) out[m[1]] = part.trim();
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Selection

// What the selection rules look at. Each task builds one from its own input.
export type SkillContext = {
  codes: string[];
  recentReset: boolean;
  monitorsIncomplete: boolean;
  permanentCodes: boolean;
  region: string;
};

export type SectionId =
  | "obd-semantics"
  | "reading-codes"
  | `family:${Family}`
  | "evidence"
  | "appraisal-impact"
  | "canada";

export type SelectedSection = { id: SectionId; reason: string };

export function selectSections(task: SkillTask, ctx: SkillContext): SelectedSection[] {
  const out: SelectedSection[] = [];
  const hasCodes = ctx.codes.length > 0;

  if (ctx.recentReset || ctx.monitorsIncomplete || ctx.permanentCodes || task === "explain-report") {
    const why = [
      ctx.recentReset && "recent reset",
      ctx.monitorsIncomplete && "incomplete monitors",
      ctx.permanentCodes && "permanent codes",
      task === "explain-report" && "report readers need the basics",
    ].filter(Boolean);
    out.push({ id: "obd-semantics", reason: why.join(", ") });
  }
  if (hasCodes) {
    out.push({ id: "reading-codes", reason: "the scan has trouble codes" });
    const families = new Map<Family, string[]>();
    for (const code of ctx.codes) {
      const f = familyForCode(code);
      if (f) families.set(f, [...(families.get(f) ?? []), code]);
    }
    // FAMILIES order, so the prompt is the same whatever order the codes came in.
    for (const f of FAMILIES) {
      const codes = families.get(f);
      if (codes) out.push({ id: `family:${f}`, reason: [...new Set(codes)].sort().join(", ") });
    }
  }
  if ((task === "diagnose" || task === "chat") && hasCodes) out.push({ id: "evidence", reason: "ranking causes" });
  if ((task === "diagnose" || task === "explain-report" || task === "chat") && hasCodes) {
    out.push({ id: "appraisal-impact", reason: "what the codes mean for the deal" });
  }
  if (/^CA\b/i.test(ctx.region)) out.push({ id: "canada", reason: `region ${ctx.region}` });
  return out;
}

const TASK_FILE: Record<SkillTask, SkillFile> = {
  diagnose: "tasks/diagnose.md",
  "explain-report": "tasks/explain-report.md",
  "narrate-drive": "tasks/narrate-drive.md",
  chat: "tasks/chat.md",
};

function sectionText(id: SectionId): string {
  const files = readSkillFiles();
  if (id === "obd-semantics") return files["reference/obd-semantics.md"];
  if (id === "evidence") return files["reference/evidence.md"];
  if (id === "appraisal-impact") return files["reference/appraisal-impact.md"];
  if (id === "canada") return files["reference/canada.md"];
  const key = id === "reading-codes" ? "reading-codes" : id.slice("family:".length);
  const text = familySections()[key];
  if (!text) throw new Error(`Skill section ${id} is missing from dtc-families.md`);
  return text;
}

export type AssembledSkill = {
  version: string;
  task: SkillTask;
  sections: SelectedSection[];
  core: string;
  selected: string;
  // System prompt blocks: the core with a cache breakpoint, then the per-request selection (if any).
  system: Anthropic.TextBlockParam[];
};

export function assembleSkill(task: SkillTask, ctx: SkillContext): AssembledSkill {
  const files = readSkillFiles();
  const core = [files["SKILL.md"], files["reference/wording.md"], files[TASK_FILE[task]]].map(renderSkillText).join("\n\n");
  const sections = selectSections(task, ctx);
  const selected = sections.map((s) => renderSkillText(sectionText(s.id))).join("\n\n");
  // Stable core first so it can be cached across requests (tools render before system, so the strict tool
  // schema is part of the same cached prefix). The selection varies per scan and goes after the breakpoint.
  const system: Anthropic.TextBlockParam[] = [{ type: "text", text: core, cache_control: { type: "ephemeral" } }];
  if (selected) system.push({ type: "text", text: `# Reference for this scan\n\n${selected}` });
  return { version: skillVersion(), task, sections, core, selected, system };
}

export function systemChars(skill: AssembledSkill): number {
  return skill.system.reduce((n, b) => n + b.text.length, 0);
}

// ---------------------------------------------------------------------------------------------------------
// Diagnosis

// Same thresholds as the RF-CLEARED-RECENT rule (PLAN.md §11): under 160 km, 10 warm-ups or 300 minutes.
const RESET = { km: 160, warmups: 10, minutes: 300 } as const;

export function recentlyReset(c: Pick<DiagnosisRequest["sinceCleared"], "distanceKm" | "warmups" | "minutes">): boolean {
  return (
    (c.distanceKm !== null && c.distanceKm < RESET.km) ||
    (c.warmups !== null && c.warmups < RESET.warmups) ||
    (c.minutes !== null && c.minutes < RESET.minutes)
  );
}

export function diagnosisContext(req: DiagnosisRequest): SkillContext {
  const monitors = Object.values(req.monitors).filter((m) => m !== undefined);
  return {
    codes: [...new Set(req.dtcs.map((d) => d.code.toUpperCase()))].sort(),
    recentReset: recentlyReset(req.sinceCleared) || req.redFlags.some((r) => r.id === "RF-CLEARED-RECENT"),
    monitorsIncomplete: monitors.some((m) => m.state === "incomplete"),
    permanentCodes: req.dtcs.some((d) => d.kind === "permanent"),
    region: req.region,
  };
}

export const diagnosisSkill = (req: DiagnosisRequest): AssembledSkill => assembleSkill("diagnose", diagnosisContext(req));
