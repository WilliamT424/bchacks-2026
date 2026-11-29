// @vitest-environment node
// Protects the chat routes against the contract the frontend builds on (docs/api.md): GET history and chips,
// POST as JSON and as server-sent events (delta… then done), DELETE, scan_required, invalid messages, the PIN
// gate, the rate limit, the customer audience without offer math, and the "unavailable" fallback when the AI
// fails (live mode with a stubbed stream; tests never use the network).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as clearRoute, GET as historyRoute, POST as chatRoute } from "@/app/api/appraisals/[id]/chat/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { CHAT_NOTICES, CHAT_RATE_LIMIT, CHAT_UNAVAILABLE_ANSWER, resetChatRateLimits } from "@/lib/ai/chat";
import * as client from "@/lib/ai/client";
import { config } from "@/lib/config";
import { updateAppraisal } from "@/lib/db/appraisals";
import { closeDb } from "@/lib/db/client";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Reply = { message: { id: string; role: string; content: string; createdAt: string }; source: string; suggestions: string[]; notice: string | null };

beforeEach(() => {
  closeDb();
  resetChatRateLimits();
});
afterEach(() => {
  config.APP_PIN = undefined;
  config.AI_MODE = "mock";
  vi.restoreAllMocks();
});

async function demo(scenarioId = "cleared-jetta"): Promise<string> {
  const res = await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId, customerFirstName: "Priya" }), noParams);
  return (await readBody<{ id: string }>(res)).id;
}

function ask(id: string, body: unknown, headers: Record<string, string> = {}) {
  const req = request("POST", `/api/appraisals/${id}/chat`, body);
  for (const [k, v] of Object.entries(headers)) req.headers.set(k, v);
  return chatRoute(req, ctx({ id }));
}

// Parses an SSE body into [event, data] pairs.
async function events(res: Response): Promise<Array<[string, unknown]>> {
  const text = await res.text();
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)![1];
      const data = JSON.parse(/^data: (.+)$/m.exec(block)![1]);
      return [event, data] as [string, unknown];
    });
}

describe("POST /api/appraisals/:id/chat (JSON)", () => {
  it("answers the hero car in mock mode and stores both turns", async () => {
    const id = await demo();
    const res = await ask(id, { message: "Is it safe to drive?" });
    expect(res.status).toBe(200);
    const reply = await readBody<Reply>(res);
    expect(reply.source).toBe("fixture");
    expect(reply.notice).toBe(CHAT_NOTICES.fixture);
    expect(reply.message).toMatchObject({ role: "assistant", id: expect.stringMatching(/^[0-9A-Z]{26}$/) });
    expect(reply.message.content.length).toBeGreaterThan(20);
    expect(reply.suggestions.length).toBeLessThanOrEqual(3);

    const history = await readBody<{ messages: Reply["message"][]; suggestions: string[] }>(
      await historyRoute(request("GET", `/api/appraisals/${id}/chat`), ctx({ id })),
    );
    expect(history.messages.map((m) => [m.role, m.content])).toEqual([
      ["user", "Is it safe to drive?"],
      ["assistant", reply.message.content],
    ]);
    expect(history.messages[0]).not.toHaveProperty("audience");
    expect(history.suggestions).not.toContain("Is it safe to drive?");
  });

  it("rejects an empty or too-long message and a bad audience", async () => {
    const id = await demo();
    for (const body of [{ message: "   " }, { message: "x".repeat(2001) }, { message: "Hi", audience: "seller" }, {}]) {
      const res = await ask(id, body);
      expect(res.status).toBe(400);
      expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("invalid_request");
    }
  });

  it("needs a scan (409), an existing appraisal (404) and the PIN when one is set (401)", async () => {
    const failed = await demo("failed-scan");
    const res = await ask(failed, { message: "Is it safe?" });
    expect(res.status).toBe(409);
    expect((await readBody<{ error: { code: string } }>(res)).error.code).toBe("scan_required");
    expect((await ask("missing", { message: "Hi" })).status).toBe(404);

    const id = await demo();
    config.APP_PIN = "1234";
    expect((await ask(id, { message: "Hi" })).status).toBe(401);
    expect((await historyRoute(request("GET", `/api/appraisals/${id}/chat`), ctx({ id }))).status).toBe(401);
    expect((await clearRoute(request("DELETE", `/api/appraisals/${id}/chat`), ctx({ id }))).status).toBe(401);
    expect((await ask(id, { message: "Hi" }, { "x-app-pin": "1234" })).status).toBe(200);
  });

  it(`answers 429 chat_rate_limited after ${CHAT_RATE_LIMIT.messages} questions in a minute`, async () => {
    const id = await demo();
    for (let i = 0; i < CHAT_RATE_LIMIT.messages; i++) expect((await ask(id, { message: `Question ${i}` })).status).toBe(200);
    const res = await ask(id, { message: "One more" });
    expect(res.status).toBe(429);
    expect((await readBody<{ error: { code: string; action: string } }>(res)).error).toMatchObject({ code: "chat_rate_limited", action: expect.any(String) });
  });

  it("never gives the customer audience the dealer's offer math", async () => {
    const id = await demo();
    updateAppraisal(id, {
      estimate: { currency: "USD", laborRate: 150, lines: [], totals: { low: 900, expected: 1135, high: 1400 }, tradeIn: { base: 9000, suggested: 7865, deduction: 1135, explanation: [] } },
    });
    const customer = await readBody<Reply>(await ask(id, { message: "What's the offer and the repair cost?", audience: "customer" }));
    expect(customer.message.content).toContain("$1,135");
    expect(customer.message.content).not.toMatch(/7,865|9,000/);
    const dealer = await readBody<Reply>(await ask(id, { message: "What's the offer and the repair cost?", audience: "dealer" }));
    expect(dealer.message.content).toContain("$7,865");
  });
});

describe("POST /api/appraisals/:id/chat (server-sent events)", () => {
  it("streams delta events, then one done event with the stored message", async () => {
    const id = await demo();
    const res = await ask(id, { message: "Why does the car still remember P0420?" }, { accept: "text/event-stream" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/event-stream/);
    const list = await events(res);
    const names = list.map(([e]) => e);
    expect(names.filter((n) => n === "delta").length).toBeGreaterThan(1);
    expect(names.at(-1)).toBe("done");
    expect(names.slice(0, -1).every((n) => n === "delta")).toBe(true);
    const text = list.filter(([e]) => e === "delta").map(([, d]) => (d as { text: string }).text).join("");
    const done = list.at(-1)![1] as Reply;
    expect(done.message.content).toBe(text);
    expect(done).toMatchObject({ source: "fixture", notice: CHAT_NOTICES.fixture });
    expect(Array.isArray(done.suggestions)).toBe(true);
  });

  it("sends an error event if the server fails after the stream started", async () => {
    const id = await demo();
    const chat = await import("@/lib/ai/chat");
    vi.spyOn(chat, "answerChat").mockRejectedValueOnce(new Error("disk full"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const list = await events(await ask(id, { message: "Hi" }, { accept: "text/event-stream" }));
    expect(list).toEqual([["error", { error: { code: "chat_unavailable", message: expect.any(String), action: expect.any(String) } }]]);
  });
});

describe("live mode with a stubbed stream", () => {
  it("never puts the customer's name or the VIN in what it sends, and streams the model's text", async () => {
    const id = await demo();
    config.AI_MODE = "live";
    const stream = vi.spyOn(client, "streamMessage").mockImplementation(async (_params, { onText }) => {
      onText("Yes, with ");
      onText("caution.");
      return {
        id: "m",
        type: "message",
        role: "assistant",
        model: "m",
        stop_reason: "tool_use",
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [
          { type: "text", text: "Yes, with caution.", citations: null },
          { type: "tool_use", id: "t", name: "suggest_follow_ups", input: { questions: ["Can I drive it home?"] } },
        ],
      } as never;
    });
    const list = await events(await ask(id, { message: "Is it safe?" }, { accept: "text/event-stream" }));
    expect(list.map(([e]) => e)).toEqual(["delta", "delta", "done"]);
    expect(list[2][1]).toMatchObject({ source: "ai", notice: null, suggestions: ["Can I drive it home?"], message: { content: "Yes, with caution." } });
    const sent = JSON.stringify(stream.mock.calls[0][0]);
    expect(sent).not.toContain("Priya");
    expect(sent).not.toMatch(/"vin"|DEMO|[A-HJ-NPR-Z0-9]{17}/);
    expect(sent).not.toContain(id);
  });

  it("answers source unavailable with a polite fallback when the AI fails, never an HTTP error", async () => {
    const id = await demo();
    config.AI_MODE = "live";
    vi.spyOn(client, "streamMessage").mockRejectedValue(new Error("connect ECONNREFUSED"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await ask(id, { message: "Is it safe?" });
    expect(res.status).toBe(200);
    expect(await readBody<Reply>(res)).toMatchObject({ source: "unavailable", notice: CHAT_NOTICES.unavailable, message: { content: CHAT_UNAVAILABLE_ANSWER } });
    const list = await events(await ask(id, { message: "Again?" }, { accept: "text/event-stream" }));
    expect(list.map(([e]) => e)).toEqual(["done"]);
    expect(list[0][1]).toMatchObject({ source: "unavailable" });
  });
});

describe("DELETE /api/appraisals/:id/chat", () => {
  it("clears the conversation (204) and 404s for an unknown appraisal", async () => {
    const id = await demo();
    await ask(id, { message: "Is it safe to drive?" });
    const res = await clearRoute(request("DELETE", `/api/appraisals/${id}/chat`), ctx({ id }));
    expect(res.status).toBe(204);
    const history = await readBody<{ messages: unknown[]; suggestions: string[] }>(await historyRoute(request("GET", `/api/appraisals/${id}/chat`), ctx({ id })));
    expect(history.messages).toEqual([]);
    expect(history.suggestions).toContain("Is it safe to drive?");
    expect((await clearRoute(request("DELETE", "/api/appraisals/nope/chat"), ctx({ id: "nope" }))).status).toBe(404);
  });
});
