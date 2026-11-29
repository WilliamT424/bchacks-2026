// Test-drive narration (docs/ai-skill.md): explains the findings that the rules in src/lib/drive produced for
// one recorded drive. The AI never makes findings; it only explains the ones it is given, one point per
// finding. Live mode uses the appraisal skill's narrate-drive task; mock mode and any AI problem give a
// deterministic template from the findings' own text.
import "server-only";
import { z } from "zod/v4";
import { config } from "../config";
import { getDb, type Db } from "../db/client";
import { BANNED_WORDS } from "../rules/copy";
import { DTC_CODE_PATTERN } from "../scan/types";
import { cacheKey, readAiCache, writeAiCache } from "./cache";
import { createMessage as sdkCreateMessage, type CreateMessage } from "./client";
import { fitNarrationInput } from "./fit";
import { scrubText } from "./postValidate";
import type { DiagnosisRequest } from "./schemas";
import { assembleSkill } from "./skills/load";
import { callTool, checkTexts } from "./toolCall";

export const NARRATE_PROMPT_VERSION = "narrate-v1";
export const NARRATE_TOOL_NAME = "submit_drive_narration";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 30_000;

export const NARRATE_NOTICES = {
  demo: "Demo mode: this is a standard summary of the drive, not a live AI answer.",
  offline: "Smart narration is offline right now. Showing the drive findings as recorded.",
} as const;

const SeveritySchema = z.enum(["high", "medium", "info"]);
const SEVERITY_ORDER = { high: 0, medium: 1, info: 2 } as const;

// What the phone sends: the drive summary and the findings from src/lib/drive (DriveSummary, DriveFinding).
// Limits keep a buggy or hostile client from sending a novel to the AI.
export const DriveNarrationInputSchema = z.object({
  summary: z.object({
    minutes: z.number().min(0).max(24 * 60),
    distanceKm: z.number().min(0).max(5_000),
    maxSpeedKph: z.number().min(0).max(400).nullable(),
    maxCoolantC: z.number().min(-60).max(200).nullable(),
    codesSeen: z.array(z.string().regex(DTC_CODE_PATTERN)).max(20),
  }),
  findings: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        severity: SeveritySchema,
        title: z.string().min(1).max(120),
        detail: z.string().max(500),
        likelyCause: z.string().max(300).optional(),
        evidence: z.array(z.object({ label: z.string().max(60), value: z.string().max(80) })).max(10),
      }),
    )
    .max(12),
});
export type DriveNarrationInput = z.infer<typeof DriveNarrationInputSchema>;

export const DriveNarrationSchema = z.object({
  summary: z.string().min(1).max(500),
  points: z.array(z.object({ findingId: z.string().min(1).max(60), text: z.string().min(1).max(300) })).max(12),
  nextSteps: z.array(z.string().min(1).max(200)).max(3),
});
export type DriveNarration = z.infer<typeof DriveNarrationSchema>;

export const DriveNarrationResultSchema = z.object({
  source: z.enum(["ai", "template"]),
  model: z.string().nullable(),
  promptVersion: z.string(),
  createdAt: z.string(),
  cached: z.boolean(),
  notice: z.string().nullable(),
  narration: DriveNarrationSchema,
});
export type DriveNarrationResult = z.infer<typeof DriveNarrationResultSchema>;

// What the model sees: vehicle data only (the same explicit fields as the diagnosis request), never ids.
export type DriveNarrationRequest = {
  vehicle: DiagnosisRequest["vehicle"];
  units: "imperial" | "metric";
  region: string;
  drive: DriveNarrationInput["summary"];
  findings: DriveNarrationInput["findings"];
};

const bySeverity = <T extends { severity: keyof typeof SEVERITY_ORDER }>(items: T[]): T[] =>
  [...items].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

export function narrateUserMessage(r: DriveNarrationRequest): string {
  return [
    "One recorded test drive and the findings the app's rules produced, as JSON. Distances are km, speeds km/h, temperatures °C.",
    "```json",
    JSON.stringify(r),
    "```",
    r.units === "metric" ? "Write distances in kilometres (km) and speeds in km/h." : "Write distances in miles and speeds in mph (1 mile = 1.609 km).",
    `Write exactly one point per finding, using its id. Call the ${NARRATE_TOOL_NAME} tool with your answer.`,
  ].join("\n");
}

export function templateNarration(r: DriveNarrationRequest): DriveNarration {
  const findings = bySeverity(r.findings);
  const notable = findings.filter((f) => f.severity !== "info");
  const summary =
    findings.length === 0
      ? "The test drive showed nothing unusual in the readings we recorded. A short drive can't show every problem, for example ones that need a long highway run or a cold start."
      : notable.length === 0
        ? `The test drive recorded ${findings.length === 1 ? "one note" : `${findings.length} notes`}, none of them a warning. Most important: ${findings[0].title}.`
        : `The test drive raised ${notable.length === 1 ? "one finding" : `${notable.length} findings`} worth checking. Most important: ${notable[0].title}.`;
  const nextSteps: string[] = [];
  if (r.drive.codesSeen.length) nextSteps.push("Re-scan the car to see whether the codes from the drive are stored.");
  if (notable.length) nextSteps.push("Have a shop confirm the cause before relying on the car's condition.");
  return {
    summary: summary.slice(0, 500),
    points: findings.map((f) => ({ findingId: f.id, text: [f.detail, f.likelyCause].filter(Boolean).join(" ").slice(0, 300) || f.title })),
    nextSteps,
  };
}

function checkNarration(r: DriveNarrationRequest) {
  return (n: DriveNarration) => {
    const known = new Map(r.findings.map((f) => [f.id, f]));
    const warnings: string[] = [];
    const errors: string[] = [];
    const seen = new Set<string>();
    const points = n.points.filter((p) => {
      if (!known.has(p.findingId)) {
        warnings.push(`Dropped a point for unknown finding ${p.findingId}`);
        return false;
      }
      if (seen.has(p.findingId)) {
        warnings.push(`Dropped a second point for ${p.findingId}`);
        return false;
      }
      seen.add(p.findingId);
      return true;
    });
    const missing = r.findings.filter((f) => !seen.has(f.id)).map((f) => f.id);
    if (missing.length) errors.push(`Missing a point for these findings: ${missing.join(", ")}.`);

    const texts: Array<[string, string]> = [
      ["summary", n.summary],
      ...points.map((p): [string, string] => [`points.${p.findingId}`, p.text]),
      ...n.nextSteps.map((s, i): [string, string] => [`nextSteps[${i}]`, s]),
    ];
    const checked = checkTexts(texts, scrubText, BANNED_WORDS);
    const order = (id: string) => SEVERITY_ORDER[known.get(id)!.severity];
    const value: DriveNarration = {
      summary: checked.cleaned.get("summary") || n.summary,
      points: points
        .map((p) => ({ findingId: p.findingId, text: checked.cleaned.get(`points.${p.findingId}`) || known.get(p.findingId)!.title }))
        .sort((a, b) => order(a.findingId) - order(b.findingId)),
      nextSteps: n.nextSteps.map((s, i) => checked.cleaned.get(`nextSteps[${i}]`) ?? s).filter(Boolean),
    };
    return { value, warnings: [...warnings, ...checked.warnings], errors: [...errors, ...checked.errors] };
  };
}

export type NarrateOptions = { mode?: "mock" | "live"; createMessage?: CreateMessage; db?: Db; now?: Date; timeoutMs?: number };

export async function narrateDrive(r: DriveNarrationRequest, opts: NarrateOptions = {}): Promise<DriveNarrationResult> {
  const mode = opts.mode ?? config.AI_MODE;
  const now = opts.now ?? new Date();
  const template = (notice: string): DriveNarrationResult => ({
    source: "template",
    model: null,
    promptVersion: NARRATE_PROMPT_VERSION,
    createdAt: now.toISOString(),
    cached: false,
    notice,
    narration: templateNarration(r),
  });
  if (mode === "mock") return template(NARRATE_NOTICES.demo);

  try {
    const db = opts.db ?? getDb();
    const model = config.AI_MODEL_EXPLAIN;
    const skill = assembleSkill("narrate-drive", {
      codes: [...new Set(r.drive.codesSeen)].sort(),
      recentReset: false,
      monitorsIncomplete: false,
      permanentCodes: false,
      region: r.region,
    });
    const version = `${NARRATE_PROMPT_VERSION}+${skill.version}`;
    const key = cacheKey({ kind: "drive-narration", promptVersion: version, model, request: r });
    const hit = readAiCache(db, key, DriveNarrationResultSchema, now);
    if (hit) return { ...hit, cached: true };

    const outcome = await callTool({
      model,
      system: skill.system,
      userMessage: narrateUserMessage(r),
      toolName: NARRATE_TOOL_NAME,
      toolDescription: "Submit the plain-English narration of the test drive: one point per finding given.",
      schema: DriveNarrationSchema,
      check: checkNarration(r),
      fit: fitNarrationInput,
      create: opts.createMessage ?? sdkCreateMessage,
      timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    if (!outcome.ok) {
      console.warn(`[ai] drive narration fell back to the template: ${outcome.warnings.join("; ")}`);
      return template(NARRATE_NOTICES.offline);
    }
    const result: DriveNarrationResult = {
      source: "ai",
      model,
      promptVersion: version,
      createdAt: now.toISOString(),
      cached: false,
      notice: null,
      narration: outcome.value,
    };
    writeAiCache(db, key, "drive-narration", DriveNarrationResultSchema, result, now, CACHE_TTL_MS);
    return result;
  } catch (err) {
    console.warn(`[ai] drive narration failed (${err instanceof Error ? err.name : "unknown error"}); using the template`);
    return template(NARRATE_NOTICES.offline);
  }
}
