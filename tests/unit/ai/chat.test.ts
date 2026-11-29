// @vitest-environment node
// Protects the chat engine (docs/ai.md): what reaches the model (no name, VIN or ids; no offer math for the
// customer), the cached system prompt, history filtering, the checks on answers (money amounts, banned words,
// part numbers, URLs), follow-ups, the live call with a stubbed stream, the fallback and the rate limit.

import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  allowedAmounts,
  answerChat,
  CHAT_HISTORY_LIMIT,
  CHAT_NOTICES,
  CHAT_RATE_LIMIT,
  CHAT_UNAVAILABLE_ANSWER,
  chatContext,
  chatSystem,
  cleanAnswer,
  cleanFollowUps,
  FOLLOW_UP_TOOL_NAME,
  historyMessages,
  mockAnswer,
  resetChatRateLimits,
  takeChatSlot,
  UNKNOWN_AMOUNT,
} from "@/lib/ai/chat";
import type { StreamMessage } from "@/lib/ai/client";
import { createAppraisal, getAppraisal, updateAppraisal, type Appraisal } from "@/lib/db/appraisals";
import { addChatMessage, listChatMessages, type StoredChatMessage } from "@/lib/db/chat";
import { openDb } from "@/lib/db/client";
import type { Estimate } from "@/lib/estimate/estimate";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { heroScan, makeAppraisal } from "../../helpers/fixtures";

const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");
const estimate: Estimate = {
  currency: "USD",
  laborRate: 150,
  lines: [{ findingCode: "P0420", label: "Catalytic converter", kind: "parts", low: 600, expected: 750, high: 900 }],
  totals: { low: 900, expected: 1135, high: 1400 },
  tradeIn: { base: 9000, suggested: 7865, deduction: 1135, explanation: ["Repairs"] },
};
const hero = makeAppraisal({ estimate });

function message(content: unknown[], stop_reason: Anthropic.Message["stop_reason"] = "tool_use"): Anthropic.Message {
  return { id: "msg", type: "message", role: "assistant", model: "m", content, stop_reason, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } } as unknown as Anthropic.Message;
}
// A stream stub: sends the text in chunks through onText, then resolves with the final message.
function streamOf(chunks: string[], followUps?: string[], stop: Anthropic.Message["stop_reason"] = "tool_use") {
  return vi.fn<StreamMessage>(async (_params, { onText }) => {
    for (const c of chunks) onText(c);
    const content: unknown[] = [{ type: "text", text: chunks.join(""), citations: null }];
    if (followUps) content.push({ type: "tool_use", id: "toolu_f", name: FOLLOW_UP_TOOL_NAME, input: { questions: followUps } });
    return message(content, stop);
  });
}

let db: ReturnType<typeof openDb>["db"];
let stored: Appraisal;
beforeEach(() => {
  db = openDb(":memory:").db;
  resetChatRateLimits();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const created = createAppraisal({ userOdometerKm: 180890, customerFirstName: "Priya" }, "US", db);
  updateAppraisal(created.id, { scan: heroScan, redFlags: hero.redFlags, vehicle: hero.vehicle, estimate, status: "scanned" }, db);
  stored = getAppraisal(created.id, db)!;
});

describe("what the model sees", () => {
  it("never carries the customer's name, the VIN or any id", () => {
    for (const audience of ["dealer", "customer"] as const) {
      const text = JSON.stringify(chatSystem(stored, chatContext(stored, audience)));
      expect(text).not.toContain("Priya");
      expect(text).not.toContain(heroScan.vin.value ?? "no-vin");
      expect(text).not.toContain(stored.id);
    }
  });

  it("gives the dealer the offer math and the customer none of it", () => {
    expect(chatContext(hero, "dealer").offer).toEqual({ base: 9000, suggested: 7865, deduction: 1135 });
    const customer = chatContext(hero, "customer");
    expect(customer.offer).toBeNull();
    expect(JSON.stringify(customer)).not.toMatch(/9000|7865|"base"|suggested/);
    expect(customer.confidence).not.toHaveProperty("why");
    expect(customer.redFlags[0]).not.toHaveProperty("title");
  });

  it("puts the skill core first and the car's facts last, each with a cache breakpoint", () => {
    const { version, system } = chatSystem(hero, chatContext(hero, "dealer"));
    expect(version).toMatch(/^chat-v1\+trade-in-appraisal@1\+[0-9a-f]{10}$/);
    expect(system[0].text).toContain("Task: answer questions about one scanned car");
    expect(system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(system[1].text).toContain("Catalytic converter and oxygen sensors");
    expect(system[1].cache_control).toBeUndefined();
    expect(system.at(-1)!.text).toMatch(/^# This car/);
    expect(system.at(-1)!.text).toContain('"code":"P0420"');
    expect(system.at(-1)!.cache_control).toEqual({ type: "ephemeral" });
  });
});

describe("history", () => {
  const row = (role: "user" | "assistant", content: string, extra: Partial<StoredChatMessage> = {}): StoredChatMessage => ({
    id: content,
    appraisalId: "a",
    role,
    content,
    createdAt: "2026-11-29T10:00:00.000Z",
    source: role === "assistant" ? "ai" : null,
    audience: "dealer",
    ...extra,
  });

  it("shows a customer only customer turns, and drops fallback and demo answers", () => {
    const rows = [
      row("user", "What's the offer?"),
      row("assistant", "The suggested offer is $7,865."),
      row("user", "Is it safe?", { audience: "customer" }),
      row("assistant", "Yes, with caution.", { audience: "customer" }),
      row("user", "And the cost?", { audience: "customer" }),
      row("assistant", CHAT_UNAVAILABLE_ANSWER, { audience: "customer", source: "unavailable" }),
    ];
    const customer = historyMessages(rows, "customer");
    expect(JSON.stringify(customer)).not.toContain("7,865");
    expect(customer.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(JSON.stringify(historyMessages(rows, "dealer"))).toContain("7,865");
  });

  it("keeps the last turns, starts with the user and caches the last one", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(i % 2 ? "assistant" : "user", `m${i}`));
    const out = historyMessages(rows, "dealer");
    expect(out.length).toBeLessThanOrEqual(CHAT_HISTORY_LIMIT);
    expect(out[0].role).toBe("user");
    expect(out.at(-1)!.content).toEqual([{ type: "text", text: "m29", cache_control: { type: "ephemeral" } }]);
  });
});

describe("checks on the answer", () => {
  const allowed = allowedAmounts(chatContext(hero, "dealer"));

  it("keeps amounts from the estimate and replaces invented ones", () => {
    const { text } = cleanAnswer("Repairs are about $1,135 (up to $1,400), at $150 an hour. A new converter is $2,300 or 450 dollars.", allowed);
    expect(text).toContain("$1,135");
    expect(text).toContain("$1,400");
    expect(text).toContain("$150");
    expect(text).not.toContain("2,300");
    expect(text).not.toContain("450 dollars");
    expect(text).toContain(UNKNOWN_AMOUNT);
  });

  it("removes the offer amounts from a customer answer", () => {
    const { text } = cleanAnswer("The offer is $7,865.", allowedAmounts(chatContext(hero, "customer")));
    expect(text).not.toContain("7,865");
  });

  it("replaces banned words with neutral ones", () => {
    const { text, warnings } = cleanAnswer("Nothing shows the car was tampered with. Scam is not the word.", allowed);
    expect(text).not.toMatch(BANNED);
    expect(text).toContain("altered");
    expect(text).toContain("Bad deal");
    expect(warnings).toHaveLength(2);
  });

  it("removes part numbers and URLs but keeps the Markdown layout", () => {
    const { text } = cleanAnswer("Two checks:\n\n- Order 06K-131-701-AB from https://example.com/x\n- Smoke test the exhaust", allowed);
    expect(text).not.toMatch(/06K|https?:/);
    expect(text.split("\n")).toHaveLength(4);
    expect(text).toContain("- Smoke test the exhaust");
  });

  it("fits follow-ups, drops ones already asked and banned ones", () => {
    expect(cleanFollowUps({ questions: ["Is it safe to drive?", "Was it tampered with?", "word ".repeat(40), "Fourth?"] }, ["is it safe to drive?"])).toEqual([
      expect.stringMatching(/…$/),
    ]);
    expect(cleanFollowUps({ questions: "nope" }, [])).toEqual([]);
    expect(cleanFollowUps(undefined, [])).toEqual([]);
  });
});

describe("mock answers", () => {
  it.each([
    ["Is it safe to drive?", /caution|Yes|No|can't say/],
    ["What will the repair cost?", /\$1,135/],
    ["What does 'codes cleared recently' mean for this car?", /reset recently/],
    ["Why does the car still remember P0420?", /still remembers/],
    ["What should I ask the seller?", /battery/],
    ["Tell me a joke", /.+/],
  ])("%s", (q, expected) => {
    const answer = mockAnswer(q, hero, chatContext(hero, "dealer"));
    expect(answer).toMatch(expected);
    expect(answer).not.toMatch(BANNED);
  });

  it("never gives the customer the offer", () => {
    expect(mockAnswer("What's the offer?", hero, chatContext(hero, "customer"))).not.toMatch(/7,865|9,000|offer is/);
    expect(mockAnswer("What's the offer?", hero, chatContext(hero, "dealer"))).toMatch(/7,865/);
  });

  it("streams in chunks and stores both turns", async () => {
    const deltas: string[] = [];
    const reply = await answerChat(stored, { message: "Is it safe to drive?", audience: "dealer" }, { mode: "mock", db, onDelta: (t) => deltas.push(t) });
    expect(reply).toMatchObject({ source: "fixture", notice: CHAT_NOTICES.fixture });
    expect(deltas.length).toBeGreaterThan(1);
    expect(deltas.join("")).toBe(reply.message.content);
    expect(listChatMessages(stored.id, db).map((m) => [m.role, m.source])).toEqual([
      ["user", null],
      ["assistant", "fixture"],
    ]);
    expect(reply.suggestions).not.toContain("Is it safe to drive?");
    expect(reply.suggestions.length).toBeLessThanOrEqual(3);
  });
});

describe("live answers with a stubbed stream", () => {
  it("streams the text, stores the cleaned answer and returns the model's follow-ups", async () => {
    const stream = streamOf(["Yes, with ", "caution. A converter costs $2,300."], ["Can I drive it home?", "How do I confirm it?"]);
    const deltas: string[] = [];
    const reply = await answerChat(stored, { message: "Is it safe?", audience: "dealer" }, { mode: "live", db, streamMessage: stream, onDelta: (t) => deltas.push(t) });
    expect(deltas).toEqual(["Yes, with ", "caution. A converter costs $2,300."]);
    expect(reply.source).toBe("ai");
    expect(reply.message.content).toBe(`Yes, with caution. A converter costs ${UNKNOWN_AMOUNT}.`);
    expect(reply.suggestions).toEqual(["Can I drive it home?", "How do I confirm it?"]);
    expect(listChatMessages(stored.id, db).at(-1)!.content).toBe(reply.message.content);

    const [params] = stream.mock.calls[0];
    expect(params.max_tokens).toBe(1500);
    expect(params.tool_choice).toEqual({ type: "auto" });
    expect((params.tools?.[0] as Anthropic.Tool & { strict?: boolean }).strict).toBe(true);
    expect((params as unknown as { output_config: unknown }).output_config).toEqual({ effort: "low" });
    expect(params.messages.at(-1)).toEqual({ role: "user", content: "Is it safe?" });
    expect(JSON.stringify(params)).not.toContain("Priya");
  });

  it("sends the stored history, not anything from the client", async () => {
    addChatMessage({ appraisalId: stored.id, role: "user", content: "First question", source: null, audience: "dealer" }, new Date(), db);
    addChatMessage({ appraisalId: stored.id, role: "assistant", content: "First answer", source: "ai", audience: "dealer" }, new Date(), db);
    const stream = streamOf(["Second answer"]);
    await answerChat(stored, { message: "Second question", audience: "dealer" }, { mode: "live", db, streamMessage: stream });
    const sent = stream.mock.calls[0][0].messages;
    expect(sent.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(JSON.stringify(sent)).toContain("First answer");
  });

  it("falls back to rule-based suggestions when the model offers none", async () => {
    const reply = await answerChat(stored, { message: "Is it safe to drive?", audience: "dealer" }, { mode: "live", db, streamMessage: streamOf(["Yes."], undefined, "end_turn") });
    expect(reply.suggestions.length).toBeGreaterThan(0);
    expect(reply.suggestions).not.toContain("Is it safe to drive?");
  });

  it.each([
    ["an API error", vi.fn<StreamMessage>(async () => Promise.reject(new Error("overloaded")))],
    ["a refusal", vi.fn<StreamMessage>(async () => message([], "refusal"))],
    ["an empty answer", vi.fn<StreamMessage>(async () => message([{ type: "tool_use", id: "t", name: FOLLOW_UP_TOOL_NAME, input: { questions: [] } }]))],
  ])("gives the polite fallback on %s, and stores it", async (_name, stream) => {
    const reply = await answerChat(stored, { message: "Is it safe?", audience: "dealer" }, { mode: "live", db, streamMessage: stream });
    expect(reply).toMatchObject({ source: "unavailable", notice: CHAT_NOTICES.unavailable, message: { content: CHAT_UNAVAILABLE_ANSWER } });
    expect(listChatMessages(stored.id, db).at(-1)!.source).toBe("unavailable");
  });

  it("keeps a customer's answer free of the offer even if the model writes it", async () => {
    const reply = await answerChat(stored, { message: "What's the offer?", audience: "customer" }, { mode: "live", db, streamMessage: streamOf(["The suggested offer is $7,865."]) });
    expect(reply.message.content).not.toContain("7,865");
  });
});

describe("rate limit", () => {
  it(`allows ${CHAT_RATE_LIMIT.messages} questions a minute per appraisal`, () => {
    const t = 1_000_000;
    for (let i = 0; i < CHAT_RATE_LIMIT.messages; i++) expect(takeChatSlot("a", t + i)).toBe(true);
    expect(takeChatSlot("a", t + 100)).toBe(false);
    expect(takeChatSlot("b", t + 100)).toBe(true);
    expect(takeChatSlot("a", t + CHAT_RATE_LIMIT.windowMs + 1)).toBe(true);
  });
});
