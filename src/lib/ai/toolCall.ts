// One strict-tool call with one repair attempt, for the smaller AI tasks (report explanation, test-drive
// narration). Same pattern as diagnose.ts: tool_choice "auto" (current models reject forced tool choice),
// stop_reason checked first, zod validates the input, `check` adds task rules, and one repair turn sends
// the problem back as an is_error tool_result. Never throws for a bad answer; API errors do throw.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { zodTool, type CreateMessage } from "./client";

export type ToolCallOptions<T> = {
  model: string;
  system: string | Anthropic.TextBlockParam[];
  userMessage: string;
  toolName: string;
  toolDescription: string;
  schema: z.ZodType<T>;
  // Trims over-long text and extra list items before validation (strict tools can't carry length limits,
  // so the model can overshoot them; see fit.ts). Structural problems still fail validation.
  fit?: (input: unknown) => unknown;
  // Fixes what it can and returns problems to send back for the repair attempt.
  check?: (value: T) => { value: T; warnings: string[]; errors: string[] };
  create: CreateMessage;
  timeoutMs: number;
  maxTokens?: number;
  onUsage?: (usage: Anthropic.Usage) => void;
};

export type ToolCallOutcome<T> = { ok: true; value: T; warnings: string[] } | { ok: false; warnings: string[] };

export async function callTool<T>(o: ToolCallOptions<T>): Promise<ToolCallOutcome<T>> {
  const signal = AbortSignal.timeout(o.timeoutMs);
  const tool = zodTool(o.toolName, o.toolDescription, o.schema);
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: o.userMessage }];
  const warnings: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await o.create(
      { model: o.model, max_tokens: o.maxTokens ?? 4_000, system: o.system, tools: [tool], tool_choice: { type: "auto" }, messages },
      { signal, timeoutMs: o.timeoutMs },
    );
    if (response.usage) o.onUsage?.(response.usage);
    if (response.stop_reason === "refusal") {
      warnings.push(`Attempt ${attempt}: the model declined the request`);
      return { ok: false, warnings };
    }

    const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === o.toolName);
    let problem: string;
    if (!toolUse) {
      problem = `There was no ${o.toolName} call in your reply. Call ${o.toolName} now with your complete answer.`;
    } else {
      const parsed = o.schema.safeParse(o.fit ? o.fit(toolUse.input) : toolUse.input);
      if (parsed.success) {
        const checked = o.check ? o.check(parsed.data) : { value: parsed.data, warnings: [], errors: [] };
        if (checked.errors.length === 0) return { ok: true, value: checked.value, warnings: [...warnings, ...checked.warnings] };
        problem = `${checked.errors.join("\n")}\nCall ${o.toolName} again with a corrected, complete answer.`;
      } else {
        problem = `The ${o.toolName} input failed validation:\n${z.prettifyError(parsed.error)}\nCall ${o.toolName} again with a corrected, complete answer.`;
      }
    }
    warnings.push(`Attempt ${attempt}: ${problem.split("\n")[0]}`);
    if (attempt === 2) break;

    messages.push({ role: "assistant", content: response.content as unknown as Anthropic.ContentBlockParam[] });
    messages.push(
      toolUse
        ? { role: "user", content: [{ type: "tool_result", tool_use_id: toolUse.id, is_error: true, content: problem }] }
        : { role: "user", content: problem },
    );
  }
  return { ok: false, warnings };
}

// Text checks shared by the AI tasks: scrubs URLs and part numbers (warning), rejects banned words (error,
// so the model rewrites it rather than the app editing words out of a sentence).
export function checkTexts(
  texts: Array<[where: string, text: string]>,
  scrub: (t: string) => { text: string; removed: string[] },
  banned: readonly string[],
): { cleaned: Map<string, string>; warnings: string[]; errors: string[] } {
  const pattern = new RegExp(`\\b(${banned.join("|")})\\b`, "i");
  const cleaned = new Map<string, string>();
  const warnings: string[] = [];
  const errors: string[] = [];
  for (const [where, text] of texts) {
    const { text: out, removed } = scrub(text);
    if (removed.length) warnings.push(`Removed ${removed.join(", ")} from ${where}`);
    const hit = pattern.exec(out);
    if (hit) errors.push(`${where} uses the word "${hit[1]}". Rewrite it in neutral words that accuse no one.`);
    cleaned.set(where, out);
  }
  return { cleaned, warnings, errors };
}
