// @vitest-environment node
// Protects the live web-search parts provider (PLAN.md §14.5 B, §14.6) with a stubbed client:
// unseen URLs are dropped, pause_turn is continued, and it stays off unless AI_MODE=live.

import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { CreateMessage } from "@/lib/ai/client";
import { config } from "@/lib/config";
import { createClaudeWebProvider, EXTRACT_TOOL_NAME, researchPrompt } from "@/lib/parts/providers/claudeWeb";
import { LIVE_TIMEOUT_MS } from "@/lib/parts/resolver";
import { taxonomyById } from "@/lib/parts/taxonomy";
import type { PartQuery } from "@/lib/parts/types";
import { heroVehicle } from "../../helpers/fixtures";

const query: PartQuery = {
  vehicle: heroVehicle,
  vin: "3VWD17AJ9EM359623",
  partType: taxonomyById("catalytic-converter")!,
  position: "Bank 1",
  qty: 1,
  region: "US",
  currency: "USD",
  preferOem: false,
};

function message(content: unknown[], stop_reason: string): Anthropic.Message {
  return { id: "m", type: "message", role: "assistant", model: "test-model", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } as unknown as Anthropic.Message;
}

const searchResult = {
  type: "web_search_tool_result",
  tool_use_id: "srvtoolu_1",
  content: [{ type: "web_search_result", url: "https://parts.example.com/cat/1418", title: "Cat", encrypted_content: "x", page_age: null }],
};
const citedText = {
  type: "text",
  text: "OEM part 06K-131-701 at the dealer site for $1,450; aftermarket unit for $520.",
  citations: [{ type: "web_search_result_location", url: "https://dealer.example.org/oem/06k131701", title: "Dealer", encrypted_index: "x", cited_text: "..." }],
};

const extracted = {
  offers: [
    { title: "Aftermarket cat", kind: "aftermarket", price: { amount: 520, currency: "USD" }, supplier: "parts.example.com", url: "https://parts.example.com/cat/1418?utm_source=x", fitment: "likely", fitmentReason: "Listed for 2014 Jetta" },
    { title: "OEM cat", kind: "oem", partNumber: "06K-131-701", price: { amount: 1450, currency: "USD" }, supplier: "dealer.example.org", url: "https://dealer.example.org/oem/06k131701", fitment: "confirmed", fitmentReason: "Dealer catalog" },
    { title: "Other page on a seen host", kind: "aftermarket", price: { amount: 400, currency: "USD" }, supplier: "parts.example.com", url: "https://parts.example.com/cat/other", fitment: "confirmed", fitmentReason: "?" },
    { title: "Invented listing", kind: "aftermarket", price: { amount: 99, currency: "USD" }, supplier: "made-up", url: "https://invented.example.net/p/1", fitment: "confirmed", fitmentReason: "?" },
  ],
};

function stub(research: Anthropic.Message[]) {
  const create = vi.fn<CreateMessage>();
  for (const r of research) create.mockResolvedValueOnce(r);
  create.mockResolvedValueOnce(message([{ type: "tool_use", id: "toolu_x", name: EXTRACT_TOOL_NAME, input: extracted }], "tool_use"));
  return create;
}

const liveConfig = { ...config, AI_MODE: "live" as const };

describe("ClaudeWebSearchProvider", () => {
  it("is off unless AI_MODE=live", () => {
    const provider = createClaudeWebProvider();
    expect(provider.isEnabled(config)).toBe(false);
    expect(provider.isEnabled(liveConfig)).toBe(true);
  });

  it("verifies seen URLs, keeps host-only links unverified, and drops invented URLs and their prices", async () => {
    const create = stub([message([{ type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "q" } }, searchResult, citedText], "end_turn")]);
    const offers = await createClaudeWebProvider({ createMessage: create, cfg: liveConfig }).search(query, new AbortController().signal);

    const byTitle = Object.fromEntries(offers.map((o) => [o.title, o]));
    expect(byTitle["Aftermarket cat"]).toMatchObject({ verified: true, source: "claude-web" });
    expect(byTitle["OEM cat"]).toMatchObject({ verified: true, partNumberNormalized: "06K131701" });
    expect(byTitle["Other page on a seen host"]).toMatchObject({ verified: false, fitment: "check", url: "https://parts.example.com/cat/other" });
    expect(byTitle["Invented listing"].url).toBeUndefined();
    expect(byTitle["Invented listing"].price).toBeUndefined();
    expect(byTitle["Invented listing"].verified).toBe(false);

    // Phase 1 uses the configured web search tool; phase 2 gets the seen URLs and a strict tool.
    const [research] = create.mock.calls[0];
    expect(research.model).toBe(liveConfig.AI_MODEL_PARTS);
    expect(research.tools?.[0]).toMatchObject({ type: liveConfig.PARTS_WEB_SEARCH_TOOL, name: "web_search", max_uses: liveConfig.PARTS_MAX_SEARCHES_PER_NEED });
    const [extract] = create.mock.calls[1];
    expect(extract.model).toBe(liveConfig.AI_MODEL_EXTRACT);
    expect(String(extract.messages[0].content)).toContain("https://parts.example.com/cat/1418");
    expect(String(extract.messages[0].content)).toContain("https://dealer.example.org/oem/06k131701");
  });

  it("continues a pause_turn without adding a user message", async () => {
    const paused = message([{ type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "q" } }], "pause_turn");
    const done = message([searchResult, citedText], "end_turn");
    const create = stub([paused, done]);
    await createClaudeWebProvider({ createMessage: create, cfg: liveConfig }).search(query, new AbortController().signal);
    expect(create).toHaveBeenCalledTimes(3);
    const continued = create.mock.calls[1][0].messages;
    expect(continued.map((m) => m.role)).toEqual(["user", "assistant"]);
  });

  it("puts the vehicle, VIN and part into the research prompt, with no customer data", () => {
    const prompt = researchPrompt(query);
    expect(prompt).toContain("1 × Catalytic converter Bank 1 for a 2014 Volkswagen Jetta SE");
    expect(prompt).toContain("VIN: 3VWD17AJ9EM359623");
    expect(prompt).not.toContain("Priya");
  });

  it("fails loudly when extraction doesn't call the tool, so the resolver records a provider error", async () => {
    const create = vi
      .fn<CreateMessage>()
      .mockResolvedValueOnce(message([citedText], "end_turn"))
      .mockResolvedValueOnce(message([{ type: "text", text: "no", citations: null }], "end_turn"));
    await expect(createClaudeWebProvider({ createMessage: create, cfg: liveConfig }).search(query, new AbortController().signal)).rejects.toThrow(/no tool call/);
  });

  it("gives the research and the extraction each a time limit, and both fit the resolver's budget for a live provider", async () => {
    const create = stub([message([searchResult, citedText], "end_turn")]);
    await createClaudeWebProvider({ createMessage: create, cfg: liveConfig }).search(query, new AbortController().signal);
    const [research, extraction] = create.mock.calls.map(([, options]) => options.timeoutMs);
    // The research measured 40 s on 29 Nov 2026, so its limit needs room above that.
    expect(research).toBeGreaterThanOrEqual(60_000);
    expect(research + extraction).toBeLessThanOrEqual(LIVE_TIMEOUT_MS);
  });
});
