// Anthropic SDK access for the AI features. Everything that calls the API goes through a
// CreateMessage function, so tests can pass a stub and never reach the network.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { config } from "../config";

export type CreateMessage = (
  params: Anthropic.MessageCreateParamsNonStreaming,
  options: { signal: AbortSignal; timeoutMs: number },
) => Promise<Anthropic.Message>;

let client: Anthropic | null = null;

function sdk(): Anthropic {
  // With no ANTHROPIC_API_KEY the SDK falls back to its other credential sources; if there are none,
  // the request fails and callers fall back to non-AI behaviour.
  client ??= new Anthropic({ apiKey: config.ANTHROPIC_API_KEY || undefined, maxRetries: 1 });
  return client;
}

export const createMessage: CreateMessage = (params, { signal, timeoutMs }) =>
  sdk().messages.create(params, { signal, timeout: timeoutMs });

// Streaming: calls onText with each text delta as it arrives and resolves with the final message. The chat
// uses it; tests pass a stub that calls onText with canned chunks.
export type StreamMessage = (
  params: Anthropic.MessageStreamParams,
  options: { signal: AbortSignal; timeoutMs: number; onText: (delta: string) => void },
) => Promise<Anthropic.Message>;

export const streamMessage: StreamMessage = (params, { signal, timeoutMs, onText }) => {
  const stream = sdk().messages.stream(params, { signal, timeout: timeoutMs });
  stream.on("text", (delta) => onText(delta));
  return stream.finalMessage();
};

// JSON-Schema keywords strict tool use doesn't accept. zod still checks all of them on the result.
const UNSUPPORTED_KEYS = new Set([
  "$schema",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "pattern",
  "maxItems",
]);

function stripUnsupported(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripUnsupported);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (UNSUPPORTED_KEYS.has(key)) continue;
    // Only minItems of 0 or 1 is supported.
    if (key === "minItems" && typeof value === "number" && value > 1) continue;
    out[key] = stripUnsupported(value);
  }
  return out;
}

// A strict custom tool whose input schema comes from a zod schema (PLAN.md §7.2).
// The installed SDK's Tool type predates `strict`, hence the assertion.
export function zodTool(name: string, description: string, schema: z.ZodType): Anthropic.Tool {
  const inputSchema = stripUnsupported(z.toJSONSchema(schema)) as Anthropic.Tool.InputSchema;
  return { name, description, input_schema: inputSchema, strict: true } as Anthropic.Tool;
}
