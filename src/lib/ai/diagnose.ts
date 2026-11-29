// AI diagnosis (PLAN.md §13). Mock mode serves a fixture by scenario id; live mode calls the model
// with one tool, validates with zod, allows one repair attempt, caches successes in ai_cache for 7 days
// and falls back to the KB-only diagnosis (with a visible notice) on any failure. Never throws for
// AI problems: the appraisal flow must keep working.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { config } from "../config";
import { getDb, type Db } from "../db/client";
import { cacheKey, readAiCache, writeAiCache } from "./cache";
import { createMessage as sdkCreateMessage, zodTool, type CreateMessage } from "./client";
import { kbFallbackDiagnosis } from "./fallback";
import { diagnosisFixtureFor } from "./fixtures";
import { kbLookup } from "./kb";
import { fitDiagnosisInput } from "./fit";
import { postValidate } from "./postValidate";
import { DIAGNOSE_PROMPT_VERSION, DIAGNOSE_SKILL_PROMPT_VERSION, DIAGNOSE_SYSTEM_PROMPT } from "./prompts/diagnose.system";
import { diagnosisUserMessage } from "./request";
import {
  DiagnosisResultSchema,
  DiagnosisSchema,
  type Diagnosis,
  type DiagnosisRequest,
  type DiagnosisResult,
} from "./schemas";
import { diagnosisSkill } from "./skills/load";

export const NOTICES = {
  aiUnavailable: "Smart diagnosis is offline right now. Showing standard code descriptions instead.",
  demoFixture: "Demo mode: this diagnosis is a saved example, not a live AI answer.",
  demoNoFixture: "Demo mode: showing standard code descriptions for this car.",
} as const;

export const DIAGNOSIS_TOOL_NAME = "submit_diagnosis";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 45_000;
const MAX_TOKENS = 16_000;

export type DiagnoseOptions = {
  scenarioId?: string | null;
  mode?: "mock" | "live";
  createMessage?: CreateMessage;
  db?: Db;
  now?: Date;
  timeoutMs?: number;
  // Use the trade-in appraisal skill (docs/ai-skill.md) instead of the short v2 prompt. Default: AI_SKILL.
  skill?: boolean;
  // Called with the usage of every live response (the eval reports cost and cache hits with it).
  onUsage?: (usage: Anthropic.Usage) => void;
};

type Prompt = { version: string; system: string | Anthropic.TextBlockParam[] };

// The system prompt and its version. The version is part of the ai_cache key, and the skill's version is a
// hash of its files, so editing the skill (or switching it off) stops old cached answers being served.
export function diagnosisPrompt(request: DiagnosisRequest, useSkill: boolean): Prompt {
  const v2: Prompt = { version: DIAGNOSE_PROMPT_VERSION, system: DIAGNOSE_SYSTEM_PROMPT };
  if (!useSkill) return v2;
  try {
    const skill = diagnosisSkill(request);
    return { version: `${DIAGNOSE_SKILL_PROMPT_VERSION}+${skill.version}`, system: skill.system };
  } catch (err) {
    // The skill files are read from disk; if a deploy left them out, keep diagnosing with the v2 prompt.
    console.warn(`[ai] appraisal skill unavailable (${err instanceof Error ? err.message : "unknown error"}); using ${DIAGNOSE_PROMPT_VERSION}`);
    return v2;
  }
}

function build(
  source: DiagnosisResult["source"],
  diagnosis: Diagnosis,
  extra: { notice: string | null; warnings: string[]; model?: string | null; now?: Date; promptVersion?: string },
): DiagnosisResult {
  return {
    source,
    model: extra.model ?? null,
    promptVersion: extra.promptVersion ?? DIAGNOSE_PROMPT_VERSION,
    createdAt: (extra.now ?? new Date()).toISOString(),
    cached: false,
    notice: extra.notice,
    unverifiedCodes: diagnosis.findings.map((f) => f.code).filter((code) => !kbLookup(code)),
    warnings: extra.warnings,
    diagnosis,
  };
}

export function kbFallbackResult(request: DiagnosisRequest, notice: string, warnings: string[] = []): DiagnosisResult {
  const checked = postValidate(kbFallbackDiagnosis(request), request);
  return build("kb-fallback", checked.diagnosis, { notice, warnings: [...warnings, ...checked.warnings] });
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.APIError) return `${err.name}${err.status ? ` (HTTP ${err.status})` : ""}`;
  if (err instanceof Error) return err.name;
  return "unknown error";
}

type ModelOutcome = { ok: true; diagnosis: Diagnosis; warnings: string[] } | { ok: false; warnings: string[] };

async function callModel(
  request: DiagnosisRequest,
  model: string,
  prompt: Prompt,
  create: CreateMessage,
  timeoutMs: number,
  onUsage?: (usage: Anthropic.Usage) => void,
): Promise<ModelOutcome> {
  // One deadline for the whole exchange, repair attempt included.
  const signal = AbortSignal.timeout(timeoutMs);
  const tool = zodTool(
    DIAGNOSIS_TOOL_NAME,
    "Submit the complete diagnosis: one finding per unique trouble code, causes ranked by likelihood.",
    DiagnosisSchema,
  );
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: diagnosisUserMessage(request) }];
  const warnings: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    // tool_choice "auto": current models reject forced tool choice, so the prompt asks for the call
    // and the code checks that it happened.
    const response = await create(
      { model, max_tokens: MAX_TOKENS, system: prompt.system, tools: [tool], tool_choice: { type: "auto" }, messages },
      { signal, timeoutMs },
    );
    if (response.usage) onUsage?.(response.usage);
    if (response.stop_reason === "refusal") {
      warnings.push(`Attempt ${attempt}: the model declined the request`);
      return { ok: false, warnings };
    }

    const toolUse = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === DIAGNOSIS_TOOL_NAME,
    );
    let problem: string;
    if (!toolUse) {
      problem = `There was no ${DIAGNOSIS_TOOL_NAME} call in your reply. Call ${DIAGNOSIS_TOOL_NAME} now with your complete answer.`;
    } else {
      const parsed = DiagnosisSchema.safeParse(fitDiagnosisInput(toolUse.input));
      if (parsed.success) {
        const checked = postValidate(parsed.data, request);
        if (checked.errors.length === 0) {
          return { ok: true, diagnosis: checked.diagnosis, warnings: [...warnings, ...checked.warnings] };
        }
        problem = `${checked.errors.join("\n")}\nCall ${DIAGNOSIS_TOOL_NAME} again with a corrected, complete answer.`;
      } else {
        problem = `The ${DIAGNOSIS_TOOL_NAME} input failed validation:\n${z.prettifyError(parsed.error)}\nCall ${DIAGNOSIS_TOOL_NAME} again with a corrected, complete answer.`;
      }
    }
    warnings.push(`Attempt ${attempt}: ${problem.split("\n")[0]}`);
    // Full reason in the server log only, so a rejected answer can be diagnosed.
    console.warn(`[ai] attempt ${attempt} rejected: ${problem}`);
    if (attempt === 2) break;

    // Repair turn: the assistant content goes back unchanged (thinking blocks included).
    messages.push({ role: "assistant", content: response.content as unknown as Anthropic.ContentBlockParam[] });
    messages.push(
      toolUse
        ? { role: "user", content: [{ type: "tool_result", tool_use_id: toolUse.id, is_error: true, content: problem }] }
        : { role: "user", content: problem },
    );
  }
  return { ok: false, warnings };
}

export async function diagnose(request: DiagnosisRequest, opts: DiagnoseOptions = {}): Promise<DiagnosisResult> {
  const mode = opts.mode ?? config.AI_MODE;
  const now = opts.now ?? new Date();

  if (mode === "mock") {
    const fixture = diagnosisFixtureFor(opts.scenarioId, request.units);
    const warnings: string[] = [];
    if (fixture) {
      const parsed = DiagnosisSchema.safeParse(fixture);
      if (parsed.success) {
        const checked = postValidate(parsed.data, request);
        if (checked.errors.length === 0) {
          return build("fixture", checked.diagnosis, { notice: NOTICES.demoFixture, warnings: checked.warnings, now });
        }
        warnings.push(...checked.errors);
      } else {
        warnings.push(`Fixture for ${opts.scenarioId} is invalid`);
      }
    }
    return kbFallbackResult(request, NOTICES.demoNoFixture, warnings);
  }

  const db = opts.db ?? getDb();
  const model = config.AI_MODEL_DIAGNOSE;
  const prompt = diagnosisPrompt(request, opts.skill ?? config.AI_SKILL === "on");
  const key = cacheKey({ kind: "diagnosis", promptVersion: prompt.version, model, request });
  const hit = readAiCache(db, key, DiagnosisResultSchema, now);
  if (hit) return { ...hit, cached: true };

  try {
    const outcome = await callModel(
      request,
      model,
      prompt,
      opts.createMessage ?? sdkCreateMessage,
      opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      opts.onUsage,
    );
    if (!outcome.ok) {
      console.warn(`[ai] diagnosis fell back to the KB: ${outcome.warnings.join("; ")}`);
      return kbFallbackResult(request, NOTICES.aiUnavailable, outcome.warnings);
    }
    const result = build("ai", outcome.diagnosis, { notice: null, warnings: outcome.warnings, model, now, promptVersion: prompt.version });
    writeAiCache(db, key, "diagnosis", DiagnosisResultSchema, result, now, CACHE_TTL_MS);
    return result;
  } catch (err) {
    const reason = describeError(err);
    // The API's own explanation goes to the server log only (it never reaches the client), so a 400 can be fixed.
    const detail = err instanceof Error && err.message ? `: ${err.message}` : "";
    console.warn(`[ai] diagnosis request failed (${reason}${detail}); using the KB fallback`);
    return kbFallbackResult(request, NOTICES.aiUnavailable, [`AI request failed: ${reason}`]);
  }
}
