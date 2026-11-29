// @vitest-environment node
// Protects the report explanation (docs/ai-skill.md): no VIN, ids, dates or offer reach the model; mock mode
// and AI problems give the copy-deck template; the live call uses the skill's explain-report task; banned
// words make the model rewrite; part numbers and URLs are scrubbed; answers are cached by the facts.

import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateMessage } from "@/lib/ai/client";
import {
  EXPLAIN_LABELS,
  EXPLAIN_NOTICES,
  EXPLAIN_TOOL_NAME,
  explainReport,
  reportFacts,
  templateExplanation,
  type ReportExplanation,
} from "@/lib/ai/explainReport";
import { openDb } from "@/lib/db/client";
import { DEMO_SCENARIO_IDS, getDemoScenario } from "@/lib/demo";
import { buildSignedPayload } from "@/lib/report/payload";
import { BANNED_WORDS } from "@/lib/rules/copy";
import { evaluate } from "@/lib/rules/redflags";
import { makeAppraisal } from "../../helpers/fixtures";

const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");
const payloadOpts = { reportId: "rep_SECRET_ID", issuedAt: "2026-11-29T10:00:00.000Z", appVersion: "9.9.9", units: "imperial" as const, showOffer: true };

function payloadFor(id: string) {
  const scan = getDemoScenario(id)!.scan!;
  return buildSignedPayload(makeAppraisal({ scan, redFlags: evaluate(scan, { units: "imperial", recalls: [] }) }), payloadOpts);
}
const heroPayload = buildSignedPayload(makeAppraisal(), payloadOpts);
const heroFacts = reportFacts(heroPayload, "US");

const answer: ReportExplanation = {
  summary: "The warning light is off, but the car's computer still remembers a problem with the catalytic converter system.",
  points: ["The fault memory was reset recently. That happens when codes are cleared or the battery is disconnected."],
  askTheSeller: ["Ask whether the battery was replaced recently."],
};

function message(content: unknown[], stop_reason: Anthropic.Message["stop_reason"] = "tool_use"): Anthropic.Message {
  return { id: "msg", type: "message", role: "assistant", model: "m", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } as unknown as Anthropic.Message;
}
const toolCall = (input: unknown, id = "toolu_1") => message([{ type: "tool_use", id, name: EXPLAIN_TOOL_NAME, input }]);

let db: ReturnType<typeof openDb>["db"];
beforeEach(() => {
  db = openDb(":memory:").db;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("facts sent to the model", () => {
  it("drop the VIN, report id, dates, app version and offer", () => {
    const text = JSON.stringify(heroFacts);
    expect(heroPayload.vinFromEcu).toBeTruthy();
    expect(heroPayload.offer).toBeUndefined(); // no estimate in the fixture appraisal, so check the shape too
    for (const secret of [heroPayload.vinFromEcu!, "rep_SECRET_ID", "2026-11-29T10:00", "9.9.9", "Priya"]) {
      expect(text).not.toContain(secret);
    }
    expect(Object.keys(heroFacts)).not.toContain("offer");
    expect(heroFacts.dtcs.permanent).toEqual(["P0420"]);
  });
});

describe("template (mock mode and fallback)", () => {
  it("serves the template in mock mode with the demo notice and label", async () => {
    const result = await explainReport(heroFacts, { mode: "mock" });
    expect(result).toMatchObject({ source: "template", notice: EXPLAIN_NOTICES.demo, label: EXPLAIN_LABELS.template, model: null });
    expect(result.explanation.points[0]).toMatch(/still remembers a problem/);
    expect(result.explanation.askTheSeller.join(" ")).toMatch(/battery/);
  });

  it("is the copy deck's good news for the clean car", () => {
    expect(templateExplanation(reportFacts(payloadFor("clean-civic"))).summary).toMatch(/^Good news: no fault codes/);
    expect(templateExplanation(reportFacts(payloadFor("clean-civic"))).askTheSeller).toEqual([]);
  });

  it.each(DEMO_SCENARIO_IDS.filter((id) => getDemoScenario(id)?.scan))("%s: never accusatory, within limits", (id) => {
    const e = templateExplanation(reportFacts(payloadFor(id)));
    expect(JSON.stringify(e)).not.toMatch(BANNED);
    expect(e.summary.length).toBeGreaterThan(0);
    expect(e.points.length).toBeLessThanOrEqual(4);
  });
});

describe("live mode with a stubbed client", () => {
  it("uses the explain-report skill task with one strict tool", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(answer));
    const result = await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    expect(result).toMatchObject({ source: "ai", notice: null, label: EXPLAIN_LABELS.ai, explanation: answer });
    expect(result.promptVersion).toMatch(/^explain-v1\+trade-in-appraisal@1\+/);
    const [params] = create.mock.calls[0];
    const system = params.system as Anthropic.TextBlockParam[];
    expect(system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(system[0].text).toContain("Task: explain a scan report");
    expect(system[0].text).not.toContain("Task: diagnose");
    expect(system[1].text).toContain("Recent reset plus a permanent code");
    expect(params.tool_choice).toEqual({ type: "auto" });
    expect((params.tools?.[0] as Anthropic.Tool & { strict?: boolean }).strict).toBe(true);
    expect(JSON.stringify(params)).not.toContain(heroPayload.vinFromEcu!);
  });

  it("caches by the facts", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(answer));
    await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    const second = await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    expect(create).toHaveBeenCalledTimes(1);
    expect(second.cached).toBe(true);
  });

  it("asks for a rewrite when a banned word appears", async () => {
    const create = vi
      .fn<CreateMessage>()
      .mockResolvedValueOnce(toolCall({ ...answer, summary: "The seller may be hiding a fault." }, "toolu_bad"))
      .mockResolvedValueOnce(toolCall(answer, "toolu_good"));
    const result = await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(result.explanation.summary).not.toMatch(BANNED);
    const repair = create.mock.calls[1][0].messages[2].content as Anthropic.ToolResultBlockParam[];
    expect(repair[0]).toMatchObject({ tool_use_id: "toolu_bad", is_error: true });
    expect(String(repair[0].content)).toContain("neutral");
  });

  it("scrubs part numbers and URLs", async () => {
    const create = vi.fn<CreateMessage>(async () =>
      toolCall({ ...answer, askTheSeller: ["Ask about part 06K-131-701-AB, see https://example.com/cat for details."] }),
    );
    const result = await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    expect(result.explanation.askTheSeller[0]).not.toMatch(/06K|https?:/);
  });

  it("falls back to the template on a refusal, an API error or two bad answers", async () => {
    const refusal = vi.fn<CreateMessage>(async () => message([], "refusal"));
    expect(await explainReport(heroFacts, { mode: "live", createMessage: refusal, db })).toMatchObject({
      source: "template",
      notice: EXPLAIN_NOTICES.offline,
    });
    const broken = vi.fn<CreateMessage>(async () => {
      throw new Error("connection refused");
    });
    expect((await explainReport(heroFacts, { mode: "live", createMessage: broken, db })).source).toBe("template");
    const bad = vi.fn<CreateMessage>(async () => toolCall({ summary: "" }));
    expect((await explainReport(heroFacts, { mode: "live", createMessage: bad, db })).source).toBe("template");
    expect(bad).toHaveBeenCalledTimes(2);
  });
});

describe("over-long answers", () => {
  it("are trimmed and kept, not sent back for repair", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall({ ...answer, summary: "word ".repeat(150) }));
    const result = await explainReport(heroFacts, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.explanation.summary.length).toBeLessThanOrEqual(500);
  });
});
