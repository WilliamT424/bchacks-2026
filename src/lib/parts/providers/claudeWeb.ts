// ClaudeWebSearchProvider (PLAN.md §14.5 B), live mode only. Two phases:
// 1. research with the web search server tool (pause_turn continued up to 3 times),
// 2. extract offers from the notes with a strict tool on the extract model.
// Then every URL is checked against the URLs actually seen in search results and citations (§14.6).
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { createMessage as sdkCreateMessage, zodTool, type CreateMessage } from "../../ai/client";
import { config, type Config } from "../../config";
import { normalizePartNumber } from "../rank";
import { PartOfferSchema, type PartOffer, type PartQuery, type PartsProvider } from "../types";
import { buildSeen, verifyOffers } from "../verifyUrls";

const MAX_CONTINUATIONS = 3;
const MAX_TOKENS = 16_000;
// Time limits for one API call. Measured on 29 Nov 2026 for the hero car with 4 web searches: 40 s of research,
// 13 s of extraction. Together they must fit the resolver's budget for a live provider (LIVE_TIMEOUT_MS).
const RESEARCH_TIMEOUT_MS = 60_000;
const EXTRACT_TIMEOUT_MS = 30_000;
export const EXTRACT_TOOL_NAME = "report_offers";

const ExtractedOfferSchema = PartOfferSchema.omit({ retrievedAt: true, verified: true, source: true, partNumberNormalized: true });
const ExtractSchema = z.object({ offers: z.array(ExtractedOfferSchema).max(12) });

const CARB_STATES = ["US-CA", "US-CO", "US-ME", "US-NY"];

export function researchPrompt(q: PartQuery): string {
  const v = q.vehicle;
  const engine = [v.engine.displacementL ? `${v.engine.displacementL}L` : "", v.engine.cylinders ? `${v.engine.cylinders}-cylinder` : "", v.engine.code ?? ""]
    .filter(Boolean)
    .join(" ") || "engine unknown";
  const carb = q.partType.id.startsWith("catalytic-converter")
    ? ` The region is ${q.region}${CARB_STATES.includes(q.region) ? ", a CARB state" : ""}.`
    : "";
  return `Find replacement parts for: ${q.qty} × ${q.partType.name}${q.position ? ` ${q.position}` : ""} for a ${v.year} ${v.make} ${v.model}${v.trim ? ` ${v.trim}` : ""}
with ${engine}. VIN: ${q.vin ?? "unknown"}. Region: ${q.region}. Currency: ${q.currency}.${carb}
Goals, in order:
1) The OEM part number(s) for this exact vehicle and position (from a dealer parts catalog or
   OEM parts retailer page that lists this vehicle).
2) Up to 3 reputable aftermarket alternatives that list this vehicle in their fitment, with prices.
Rules: Only report facts you saw on pages in your search results. Include each page's URL.
If fitment depends on trim/engine/production date, say so. If ${q.partType.name} is a catalytic converter
and the region is a CARB state, only list CARB-compliant (EO-numbered) units, or say none found.
Finish with a concise summary of what you found.`;
}

type ResearchOutcome = { notes: string; seenUrls: string[] };

// Collects every URL from web_search_tool_result blocks and from citations.
export function collectSeenUrls(content: Anthropic.ContentBlock[]): string[] {
  const urls: string[] = [];
  for (const block of content) {
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content) if (r.type === "web_search_result" && r.url) urls.push(r.url);
    }
    if (block.type === "text") {
      for (const c of block.citations ?? []) {
        if ("url" in c && typeof c.url === "string") urls.push(c.url);
      }
    }
  }
  return urls;
}

async function research(q: PartQuery, cfg: Config, create: CreateMessage, signal: AbortSignal, timeoutMs: number): Promise<ResearchOutcome> {
  // The installed SDK types only know the 2025 web search version, hence the assertion.
  const webSearch = { type: cfg.PARTS_WEB_SEARCH_TOOL, name: "web_search", max_uses: cfg.PARTS_MAX_SEARCHES_PER_NEED } as unknown as Anthropic.WebSearchTool20250305;
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: researchPrompt(q) }];
  const seen: string[] = [];
  let notes = "";
  for (let turn = 0; turn <= MAX_CONTINUATIONS; turn++) {
    const response = await create({ model: cfg.AI_MODEL_PARTS, max_tokens: MAX_TOKENS, tools: [webSearch], messages }, { signal, timeoutMs });
    if (response.stop_reason === "refusal") throw new Error("parts research was declined");
    seen.push(...collectSeenUrls(response.content));
    notes += response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    if (response.stop_reason !== "pause_turn") break;
    // Continue a paused server-tool turn: send the assistant content back, no extra user message.
    messages.push({ role: "assistant", content: response.content as unknown as Anthropic.ContentBlockParam[] });
  }
  return { notes: notes.trim(), seenUrls: [...new Set(seen)] };
}

async function extract(q: PartQuery, outcome: ResearchOutcome, cfg: Config, create: CreateMessage, signal: AbortSignal, timeoutMs: number) {
  const tool = zodTool(EXTRACT_TOOL_NAME, "Report the part offers found in the research notes.", ExtractSchema);
  const prompt = [
    "Convert the research notes into offers. Use only facts present in the notes. Omit any field you're unsure about. Never construct or guess URLs.",
    `Part: ${q.qty} × ${q.partType.name}${q.position ? ` (${q.position})` : ""}. Currency: ${q.currency}.`,
    "URLs that appeared in the search results:",
    ...outcome.seenUrls.map((u) => `- ${u}`),
    "Research notes:",
    outcome.notes,
    `Call the ${EXTRACT_TOOL_NAME} tool with the offers (an empty list if there are none).`,
  ].join("\n");
  const response = await create(
    { model: cfg.AI_MODEL_EXTRACT, max_tokens: MAX_TOKENS, tools: [tool], tool_choice: { type: "auto" }, messages: [{ role: "user", content: prompt }] },
    { signal, timeoutMs },
  );
  const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === EXTRACT_TOOL_NAME);
  if (!call) throw new Error("offer extraction returned no tool call");
  const parsed = ExtractSchema.safeParse(call.input);
  if (!parsed.success) throw new Error("offer extraction returned invalid offers");
  return parsed.data.offers;
}

export function createClaudeWebProvider(opts: { createMessage?: CreateMessage; cfg?: Config; timeoutMs?: number } = {}): PartsProvider {
  return {
    id: "claude-web",
    live: true,
    isEnabled: (cfg) => cfg.AI_MODE === "live",
    async search(q, signal) {
      const cfg = opts.cfg ?? config;
      const create = opts.createMessage ?? sdkCreateMessage;
      const outcome = await research(q, cfg, create, signal, opts.timeoutMs ?? RESEARCH_TIMEOUT_MS);
      if (!outcome.notes) return [];
      const extracted = await extract(q, outcome, cfg, create, signal, opts.timeoutMs ?? EXTRACT_TIMEOUT_MS);
      const retrievedAt = new Date().toISOString();
      const offers: PartOffer[] = extracted.map((o) => ({
        ...o,
        partNumberNormalized: o.partNumber ? normalizePartNumber(o.partNumber) : undefined,
        retrievedAt,
        source: "claude-web",
        verified: false,
      }));
      return verifyOffers(offers, buildSeen(outcome.seenUrls));
    },
  };
}

export const claudeWebProvider = createClaudeWebProvider();
