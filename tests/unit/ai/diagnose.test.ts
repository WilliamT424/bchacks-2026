// @vitest-environment node
// Protects the diagnosis engine (PLAN.md §13): mock fixture, KB fallback, live call shape, repair attempt,
// cache, timeout, refusal, and that no customer name or VIN reaches the AI provider.

import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateMessage } from "@/lib/ai/client";
import { diagnose, diagnosisPrompt, DIAGNOSIS_TOOL_NAME, NOTICES } from "@/lib/ai/diagnose";
import { DIAGNOSE_PROMPT_VERSION, DIAGNOSE_SYSTEM_PROMPT } from "@/lib/ai/prompts/diagnose.system";
import { kbFallbackDiagnosis } from "@/lib/ai/fallback";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import { buildDiagnosisRequest } from "@/lib/ai/request";
import { openDb } from "@/lib/db/client";
import { makeAppraisal } from "../../helpers/fixtures";

const heroRequest = buildDiagnosisRequest(makeAppraisal());
const BANNED = /\b(tampered|fraud|hiding|lied|scam)\b/i;

function message(content: unknown[], stop_reason: Anthropic.Message["stop_reason"] = "tool_use"): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test-model",
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  } as unknown as Anthropic.Message;
}

const toolCall = (input: unknown, id = "toolu_1") => message([{ type: "tool_use", id, name: DIAGNOSIS_TOOL_NAME, input }]);

let db: ReturnType<typeof openDb>["db"];
beforeEach(() => {
  db = openDb(":memory:").db;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("request building (privacy)", () => {
  it("never includes the customer's name or the VIN", () => {
    const text = JSON.stringify(heroRequest);
    expect(text).not.toContain("Priya");
    expect(text).not.toContain("3VWD17AJ9EM359623");
    expect(text).not.toContain("01TESTAPPRAISAL");
    expect(heroRequest.dtcs).toEqual([{ code: "P0420", kind: "permanent", kb: expect.objectContaining({ code: "P0420" }) }]);
  });
});

describe("mock mode", () => {
  it("serves the hero fixture by scenario id", async () => {
    const result = await diagnose(heroRequest, { scenarioId: "cleared-jetta", mode: "mock" });
    expect(result.source).toBe("fixture");
    expect(result.notice).toBe(NOTICES.demoFixture);
    expect(result.diagnosis.findings[0].code).toBe("P0420");
    expect(result.diagnosis.findings[0].causes[0].title).toMatch(/catalytic/i);
  });

  it("falls back to the KB when no fixture matches", async () => {
    const result = await diagnose(heroRequest, { scenarioId: "lean-camry", mode: "mock" });
    expect(result.source).toBe("kb-fallback");
    expect(result.notice).toBe(NOTICES.demoNoFixture);
    expect(result.diagnosis.findings[0].title).toBe("Catalyst System Efficiency Below Threshold (Bank 1)");
  });
});

describe("KB-only fallback", () => {
  it("covers known and unknown codes without AI ranking", () => {
    const d = kbFallbackDiagnosis({ ...heroRequest, dtcs: [{ code: "P0420", kind: "permanent" }, { code: "P1234", kind: "stored" }] });
    expect(d.findings.map((f) => f.code)).toEqual(["P0420", "P1234"]);
    expect(d.findings[0].causes.map((c) => c.title)).toContain("Catalytic converter");
    expect(d.findings[0].causes.every((c) => c.likelihood === "medium")).toBe(true);
    expect(d.findings[1].title).toBe("Code P1234");
  });

  it("is positive for a clean car", () => {
    expect(kbFallbackDiagnosis({ ...heroRequest, dtcs: [] }).summaryForCustomer).toMatch(/^Good news/);
  });

  it("never uses accusatory words", () => {
    const texts = [JSON.stringify(heroFixture), JSON.stringify(kbFallbackDiagnosis(heroRequest)), ...Object.values(NOTICES)];
    for (const t of texts) expect(t).not.toMatch(BANNED);
  });
});

describe("live mode with a stubbed client", () => {
  it("sends one strict tool with tool_choice auto and returns the validated answer", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(result.notice).toBeNull();
    expect(result.unverifiedCodes).toEqual([]);

    const [params, options] = create.mock.calls[0];
    expect(params.tools).toHaveLength(1);
    const tool = params.tools?.[0] as Anthropic.Tool & { strict?: boolean };
    expect(tool.name).toBe(DIAGNOSIS_TOOL_NAME);
    expect(tool.strict).toBe(true);
    expect(params.tool_choice).toEqual({ type: "auto" });
    const schemaText = JSON.stringify(tool.input_schema);
    for (const key of ["minLength", "maxLength", "minimum", "maximum", "pattern", "$schema"]) {
      expect(schemaText).not.toContain(`"${key}"`);
    }
    expect(options.timeoutMs).toBe(45_000);
    expect(JSON.stringify(params)).not.toContain("Priya");
  });

  it("hits ai_cache on the second call", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    const second = await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(create).toHaveBeenCalledTimes(1);
    expect(second.cached).toBe(true);
    expect(second.source).toBe("ai");
  });

  it("expires the cache after 7 days", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    await diagnose(heroRequest, { mode: "live", createMessage: create, db, now: new Date("2026-11-01T00:00:00Z") });
    await diagnose(heroRequest, { mode: "live", createMessage: create, db, now: new Date("2026-11-09T00:00:00Z") });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("repairs once: sends the zod error back as an is_error tool_result", async () => {
    const create = vi
      .fn<CreateMessage>()
      .mockResolvedValueOnce(toolCall({ ...heroFixture, findings: "nope" }, "toolu_bad"))
      .mockResolvedValueOnce(toolCall(heroFixture, "toolu_good"));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(create).toHaveBeenCalledTimes(2);
    const repairMessages = create.mock.calls[1][0].messages;
    expect(repairMessages).toHaveLength(3);
    expect(repairMessages[1].role).toBe("assistant");
    const toolResult = (repairMessages[2].content as Anthropic.ToolResultBlockParam[])[0];
    expect(toolResult).toMatchObject({ type: "tool_result", tool_use_id: "toolu_bad", is_error: true });
    expect(String(toolResult.content)).toContain("findings");
  });

  it("asks again when the reply has no tool call", async () => {
    const create = vi
      .fn<CreateMessage>()
      .mockResolvedValueOnce(message([{ type: "text", text: "Here is my answer...", citations: null }], "end_turn"))
      .mockResolvedValueOnce(toolCall(heroFixture));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(create.mock.calls[1][0].messages[2]).toMatchObject({ role: "user" });
  });

  it("falls back to the KB after a second invalid answer, and doesn't cache it", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall({ ...heroFixture, findings: [] }));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(create).toHaveBeenCalledTimes(2);
    expect(result.source).toBe("kb-fallback");
    expect(result.notice).toBe(NOTICES.aiUnavailable);
    expect(result.warnings.join()).toContain("P0420");
    await diagnose(heroRequest, { mode: "live", createMessage: create, db });
    expect(create).toHaveBeenCalledTimes(4);
  });

  it("falls back on a refusal, an API error, or the timeout", async () => {
    const refusal = vi.fn<CreateMessage>(async () => message([], "refusal"));
    expect((await diagnose(heroRequest, { mode: "live", createMessage: refusal, db })).source).toBe("kb-fallback");
    expect(refusal).toHaveBeenCalledTimes(1);

    const broken = vi.fn<CreateMessage>(async () => {
      throw new Error("connection refused");
    });
    const failed = await diagnose(heroRequest, { mode: "live", createMessage: broken, db });
    expect(failed).toMatchObject({ source: "kb-fallback", notice: NOTICES.aiUnavailable });

    const slow: CreateMessage = (_params, { signal }) =>
      new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    const timedOut = await diagnose(heroRequest, { mode: "live", createMessage: slow, db, timeoutMs: 20 });
    expect(timedOut.source).toBe("kb-fallback");
    expect(timedOut.warnings[0]).toContain("TimeoutError");
  });

  it("marks codes missing from the KB as unverified", async () => {
    const request = { ...heroRequest, dtcs: [{ code: "P1234", kind: "stored" as const }] };
    const answer = structuredClone(heroFixture);
    answer.findings[0].code = "P1234";
    answer.findings[0].kinds = ["stored"];
    const create = vi.fn<CreateMessage>(async () => toolCall(answer));
    const result = await diagnose(request, { mode: "live", createMessage: create, db });
    expect(result.unverifiedCodes).toEqual(["P1234"]);
  });
});

describe("the trade-in appraisal skill in the live call", () => {
  it("sends the skill core (cached) and the selected sections as the system prompt", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: true });
    const system = create.mock.calls[0][0].system as Anthropic.TextBlockParam[];
    expect(system).toHaveLength(2);
    expect(system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(system[0].text).toContain("House rules");
    expect(system[0].text).toContain("submit_diagnosis");
    expect(system[1].text).toContain("Recent reset plus a permanent code");
    expect(system[1].text).toContain("Catalytic converter and oxygen sensors");
    expect(system[1].text).not.toContain("Misfires");
    expect(result.promptVersion).toBe(diagnosisPrompt(heroRequest, true).version);
    expect(result.promptVersion).toMatch(/^diagnose-v3\+trade-in-appraisal@1\+[0-9a-f]{10}$/);
    // The user message is unchanged and still carries no customer data.
    expect(JSON.stringify(create.mock.calls[0][0])).not.toContain("Priya");
  });

  it("uses the short v2 prompt with the skill off", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: false });
    expect(create.mock.calls[0][0].system).toBe(DIAGNOSE_SYSTEM_PROMPT);
    expect(result.promptVersion).toBe(DIAGNOSE_PROMPT_VERSION);
  });

  it("keeps separate cache entries for skill on and off", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: true });
    await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: false });
    expect(create).toHaveBeenCalledTimes(2);
    const again = await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: true });
    expect(create).toHaveBeenCalledTimes(2);
    expect(again.cached).toBe(true);
  });

  it("still post-validates and falls back with the skill on", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall({ ...heroFixture, findings: [] }));
    const result = await diagnose(heroRequest, { mode: "live", createMessage: create, db, skill: true });
    expect(result.source).toBe("kb-fallback");
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("reports the usage of every response", async () => {
    const usages: Anthropic.Usage[] = [];
    const create = vi.fn<CreateMessage>(async () => toolCall(heroFixture));
    await diagnose(heroRequest, { mode: "live", createMessage: create, db, onUsage: (u) => usages.push(u) });
    expect(usages).toEqual([{ input_tokens: 1, output_tokens: 1 }]);
  });
});
