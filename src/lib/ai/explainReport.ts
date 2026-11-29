// Plain-English "what this report means" for the buyer's verify page and the customer report
// (docs/ai-skill.md, docs/api.md). Input: the facts of a signed report payload, minus anything that
// identifies a person or a document (no VIN, report id, dates or offer). Live mode asks the model with the
// appraisal skill's explain-report task; mock mode and any AI problem give a deterministic template.
// The explanation is never part of the signed report, and the result says so in `label`.
import "server-only";
import { z } from "zod/v4";
import { config } from "../config";
import { getDb, type Db } from "../db/client";
import type { SignedReportPayload } from "../report/payload";
import { BANNED_WORDS, COPY, FLAG_COPY } from "../rules/copy";
import { cacheKey, readAiCache, writeAiCache } from "./cache";
import { createMessage as sdkCreateMessage, type CreateMessage } from "./client";
import { fitExplanationInput } from "./fit";
import { scrubText } from "./postValidate";
import { assembleSkill, recentlyReset, type SkillContext } from "./skills/load";
import { callTool, checkTexts } from "./toolCall";

export const EXPLAIN_PROMPT_VERSION = "explain-v1";
export const EXPLAIN_TOOL_NAME = "submit_report_explanation";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 30_000;

export const EXPLAIN_NOTICES = {
  demo: "Demo mode: this is a standard explanation, not a live AI answer.",
  offline: "Smart explanation is offline right now. Showing a standard explanation instead.",
} as const;

export const EXPLAIN_LABELS = {
  ai: "AI explanation of this report. It is not part of the signed report.",
  template: "Standard explanation of this report. It is not part of the signed report.",
} as const;

export const ReportExplanationSchema = z.object({
  summary: z.string().min(1).max(500),
  points: z.array(z.string().min(1).max(240)).max(4),
  askTheSeller: z.array(z.string().min(1).max(200)).max(3),
});
export type ReportExplanation = z.infer<typeof ReportExplanationSchema>;

export const ReportExplanationResultSchema = z.object({
  source: z.enum(["ai", "template"]),
  model: z.string().nullable(),
  promptVersion: z.string(),
  createdAt: z.string(),
  cached: z.boolean(),
  notice: z.string().nullable(),
  label: z.string(),
  explanation: ReportExplanationSchema,
});
export type ReportExplanationResult = z.infer<typeof ReportExplanationResultSchema>;

// What the model sees. Picked field by field from the payload: no VIN, report id, dates, app version or offer.
export type ReportFacts = {
  vehicle: SignedReportPayload["vehicle"];
  units: SignedReportPayload["units"];
  region: string;
  odometerKm: number;
  odometerFromCarKm: number | null;
  mil: SignedReportPayload["mil"];
  dtcs: SignedReportPayload["dtcs"];
  monitors: SignedReportPayload["monitors"];
  resetEvidence: SignedReportPayload["resetEvidence"];
  redFlags: SignedReportPayload["redFlags"];
  scanComplete: boolean;
  demo: boolean;
};

export function reportFacts(p: SignedReportPayload, region: string = config.REGION): ReportFacts {
  return {
    vehicle: p.vehicle,
    units: p.units,
    region,
    odometerKm: p.odometer.userKm,
    odometerFromCarKm: p.odometer.pidKm,
    mil: { on: p.mil.on, dtcCount: p.mil.dtcCount },
    dtcs: { stored: [...p.dtcs.stored], pending: [...p.dtcs.pending], permanent: [...p.dtcs.permanent] },
    monitors: { ...p.monitors },
    resetEvidence: { ...p.resetEvidence },
    redFlags: p.redFlags.map((r) => ({ id: r.id, severity: r.severity, title: r.title, evidence: r.evidence.map((e) => ({ ...e })) })),
    scanComplete: p.scanComplete,
    demo: p.demo,
  };
}

const allCodes = (f: ReportFacts) => [...new Set([...f.dtcs.stored, ...f.dtcs.pending, ...f.dtcs.permanent])].sort();
const unfinished = (f: ReportFacts) => Object.values(f.monitors).some((s) => s === "incomplete");

export function explainContext(f: ReportFacts): SkillContext {
  return {
    codes: allCodes(f),
    recentReset:
      recentlyReset({
        distanceKm: f.resetEvidence.distanceSinceClearedKm,
        warmups: f.resetEvidence.warmupsSinceCleared,
        minutes: f.resetEvidence.minutesSinceCleared,
      }) || f.redFlags.some((r) => r.id === "RF-CLEARED-RECENT"),
    monitorsIncomplete: unfinished(f),
    permanentCodes: f.dtcs.permanent.length > 0,
    region: f.region,
  };
}

export function explainUserMessage(f: ReportFacts): string {
  return [
    "Facts from one signed OBD-II scan report, as JSON. Distances are in km, temperatures in °C.",
    "```json",
    JSON.stringify(f),
    "```",
    f.units === "metric" ? "Write distances in kilometres (km)." : "Write distances in miles (1 mile = 1.609 km).",
    `Call the ${EXPLAIN_TOOL_NAME} tool with your answer.`,
  ].join("\n");
}

// Deterministic explanation from the copy deck: the mock-mode answer and the fallback for any AI problem.
export function templateExplanation(f: ReportFacts): ReportExplanation {
  const codes = allCodes(f);
  const selfTestsUnfinished = unfinished(f);
  const flags = [...f.redFlags].sort((a, b) => rank(a.severity) - rank(b.severity));
  const points: string[] = [];
  for (const flag of flags) {
    if (points.length === 4) break;
    if (flag.id === "RF-PERMANENT-ONLY" && f.dtcs.permanent.length) points.push(FLAG_COPY.permanentOnly.customer(f.dtcs.permanent));
    else if (flag.id === "RF-CLEARED-RECENT") points.push(FLAG_COPY.clearedRecent.customer(selfTestsUnfinished));
    else if (flag.severity !== "info") points.push(`${flag.title}.`);
  }

  if (!f.scanComplete && points.length < 4) points.push("We couldn't finish every check, so some results are missing.");

  let summary: string;
  if (codes.length === 0 && !flags.some((r) => r.severity !== "info")) {
    summary = selfTestsUnfinished
      ? "No fault codes were found, but some self-tests haven't finished yet. A re-scan after a few days of driving will confirm the result."
      : COPY.cleanCar;
  } else if (f.dtcs.stored.length) {
    summary = COPY.storedCodesCustomer(f.dtcs.stored);
  } else {
    const n = flags.filter((r) => r.severity !== "info").length || codes.length;
    const found = `found ${n === 1 ? "one thing" : `${n} things`} worth checking before you rely on this car's condition.`;
    summary = f.mil.on ? `The scan ${found}` : `The warning light is off, but the scan ${found}`;
  }

  const askTheSeller: string[] = [];
  if (f.redFlags.some((r) => r.id === "RF-CLEARED-RECENT")) {
    askTheSeller.push("Ask whether the battery was replaced or the car had any work done recently.");
    askTheSeller.push("Ask for a re-scan after a few days of normal driving, so the self-tests can finish.");
  }
  if (codes.length) askTheSeller.push("Ask for repair records for these codes, or have a shop confirm the cause before you buy.");

  return {
    summary: summary.slice(0, 500),
    points: points.map((p) => p.slice(0, 240)),
    askTheSeller: askTheSeller.slice(0, 3).map((q) => q.slice(0, 200)),
  };
}

const rank = (s: "high" | "medium" | "info") => ({ high: 0, medium: 1, info: 2 })[s];

function checkExplanation(e: ReportExplanation) {
  const texts: Array<[string, string]> = [
    ["summary", e.summary],
    ...e.points.map((p, i): [string, string] => [`points[${i}]`, p]),
    ...e.askTheSeller.map((q, i): [string, string] => [`askTheSeller[${i}]`, q]),
  ];
  const { cleaned, warnings, errors } = checkTexts(texts, scrubText, BANNED_WORDS);
  const value: ReportExplanation = {
    summary: cleaned.get("summary") || e.summary,
    points: e.points.map((p, i) => cleaned.get(`points[${i}]`) ?? p).filter(Boolean),
    askTheSeller: e.askTheSeller.map((q, i) => cleaned.get(`askTheSeller[${i}]`) ?? q).filter(Boolean),
  };
  return { value, warnings, errors };
}

export type ExplainOptions = {
  mode?: "mock" | "live";
  createMessage?: CreateMessage;
  db?: Db;
  now?: Date;
  timeoutMs?: number;
};

export function explainPromptVersion(f: ReportFacts): { version: string; skill: ReturnType<typeof assembleSkill> } {
  const skill = assembleSkill("explain-report", explainContext(f));
  return { version: `${EXPLAIN_PROMPT_VERSION}+${skill.version}`, skill };
}

export async function explainReport(facts: ReportFacts, opts: ExplainOptions = {}): Promise<ReportExplanationResult> {
  const mode = opts.mode ?? config.AI_MODE;
  const now = opts.now ?? new Date();
  const template = (notice: string): ReportExplanationResult => ({
    source: "template",
    model: null,
    promptVersion: EXPLAIN_PROMPT_VERSION,
    createdAt: now.toISOString(),
    cached: false,
    notice,
    label: EXPLAIN_LABELS.template,
    explanation: templateExplanation(facts),
  });
  if (mode === "mock") return template(EXPLAIN_NOTICES.demo);

  try {
    const db = opts.db ?? getDb();
    const model = config.AI_MODEL_EXPLAIN;
    const { version, skill } = explainPromptVersion(facts);
    const key = cacheKey({ kind: "report-explanation", promptVersion: version, model, facts });
    const hit = readAiCache(db, key, ReportExplanationResultSchema, now);
    if (hit) return { ...hit, cached: true };

    const outcome = await callTool({
      model,
      system: skill.system,
      userMessage: explainUserMessage(facts),
      toolName: EXPLAIN_TOOL_NAME,
      toolDescription: "Submit the plain-English explanation of the scan report for an owner or buyer.",
      schema: ReportExplanationSchema,
      check: checkExplanation,
      fit: fitExplanationInput,
      create: opts.createMessage ?? sdkCreateMessage,
      timeoutMs: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    if (!outcome.ok) {
      console.warn(`[ai] report explanation fell back to the template: ${outcome.warnings.join("; ")}`);
      return template(EXPLAIN_NOTICES.offline);
    }
    const result: ReportExplanationResult = {
      source: "ai",
      model,
      promptVersion: version,
      createdAt: now.toISOString(),
      cached: false,
      notice: null,
      label: EXPLAIN_LABELS.ai,
      explanation: outcome.value,
    };
    writeAiCache(db, key, "report-explanation", ReportExplanationResultSchema, result, now, CACHE_TTL_MS);
    return result;
  } catch (err) {
    console.warn(`[ai] report explanation failed (${err instanceof Error ? err.name : "unknown error"}); using the template`);
    return template(EXPLAIN_NOTICES.offline);
  }
}
