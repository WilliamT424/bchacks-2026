// @vitest-environment node
// Protects test-drive narration (docs/ai-skill.md): findings from the real drive rules fit the input schema,
// the AI must write exactly one point per given finding (unknown ones dropped, missing ones repaired), banned
// words are rewritten, and mock mode or any AI problem gives the template.

import type Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { CreateMessage } from "@/lib/ai/client";
import {
  DriveNarrationInputSchema,
  NARRATE_NOTICES,
  NARRATE_TOOL_NAME,
  narrateDrive,
  templateNarration,
  type DriveNarrationInput,
  type DriveNarrationRequest,
} from "@/lib/ai/narrateDrive";
import { openDb } from "@/lib/db/client";
import { checkWarmup } from "@/lib/drive/rules/warmup";
import type { DriveFinding, DriveSample } from "@/lib/drive/types";
import { BANNED_WORDS } from "@/lib/rules/copy";

const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");
const samples: DriveSample[] = Array.from({ length: 13 }, (_, i) => ({ t: i * 60_000, coolantC: Math.min(70, 20 + i * 5) }));
const warmup = checkWarmup({ schemaVersion: 1, startedAt: "2026-11-29T10:00:00.000Z", durationMs: 12 * 60_000, samples, dtcChecks: [] })!;
const codeBack: DriveFinding = {
  id: "DRIVE-CODE-RETURNED",
  severity: "high",
  title: "P0420 came back during the drive",
  detail: "The catalyst code returned as pending at minute 9.",
  evidence: [{ label: "Code", value: "P0420" }],
};

const request: DriveNarrationRequest = {
  vehicle: { year: 2014, make: "Volkswagen", model: "Jetta", engine: { displacementL: 1.8, cylinders: 4, code: "1.8T" } },
  units: "metric",
  region: "CA-BC",
  drive: { minutes: 12, distanceKm: 9.4, maxSpeedKph: 72, maxCoolantC: 70, codesSeen: ["P0420"] },
  findings: [warmup, codeBack],
};

function message(content: unknown[], stop_reason: Anthropic.Message["stop_reason"] = "tool_use"): Anthropic.Message {
  return { id: "msg", type: "message", role: "assistant", model: "m", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } as unknown as Anthropic.Message;
}
const toolCall = (input: unknown, id = "toolu_1") => message([{ type: "tool_use", id, name: NARRATE_TOOL_NAME, input }]);
const good = {
  summary: "The catalyst code came back during the drive, and the engine stayed cool.",
  points: [
    { findingId: "DRIVE-WARMUP", text: "The engine stayed below normal temperature. A shop can check the thermostat." },
    { findingId: "DRIVE-CODE-RETURNED", text: "The catalyst fault returned within minutes, so it was likely not repaired." },
  ],
  nextSteps: ["Re-scan the car after the drive."],
};

let db: ReturnType<typeof openDb>["db"];
beforeEach(() => {
  db = openDb(":memory:").db;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("input", () => {
  it("accepts the drive rules' findings as they are", () => {
    expectTypeOf<DriveFinding>().toMatchTypeOf<DriveNarrationInput["findings"][number]>();
    expect(DriveNarrationInputSchema.safeParse({ summary: request.drive, findings: [warmup, codeBack] }).success).toBe(true);
  });

  it("rejects oversized input", () => {
    const many = Array.from({ length: 13 }, (_, i) => ({ ...codeBack, id: `F${i}` }));
    expect(DriveNarrationInputSchema.safeParse({ summary: request.drive, findings: many }).success).toBe(false);
  });
});

describe("template", () => {
  it("leads with the most severe finding, one point per finding", () => {
    const n = templateNarration(request);
    expect(n.summary).toContain("P0420 came back");
    expect(n.points.map((p) => p.findingId)).toEqual(["DRIVE-CODE-RETURNED", "DRIVE-WARMUP"]);
    expect(n.points[1].text).toContain("thermostat");
    expect(JSON.stringify(n)).not.toMatch(BANNED);
  });

  it("is honest about what a quiet drive doesn't cover", () => {
    const n = templateNarration({ ...request, findings: [], drive: { ...request.drive, codesSeen: [] } });
    expect(n.summary).toMatch(/nothing unusual/);
    expect(n.summary).toMatch(/can't show every problem/);
    expect(n.points).toEqual([]);
  });

  it("is served in mock mode", async () => {
    expect(await narrateDrive(request, { mode: "mock" })).toMatchObject({ source: "template", notice: NARRATE_NOTICES.demo });
  });
});

describe("live mode with a stubbed client", () => {
  it("uses the narrate-drive task, the code family and the Canadian notes", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(good));
    const result = await narrateDrive(request, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(result.promptVersion).toMatch(/^narrate-v1\+trade-in-appraisal@1\+/);
    // Ordered by severity, whatever order the model used.
    expect(result.narration.points.map((p) => p.findingId)).toEqual(["DRIVE-CODE-RETURNED", "DRIVE-WARMUP"]);
    const system = create.mock.calls[0][0].system as Anthropic.TextBlockParam[];
    expect(system[0].text).toContain("Task: narrate a test drive");
    expect(system[1].text).toContain("Catalytic converter and oxygen sensors");
    expect(system[1].text).toContain("Canadian notes");
    expect(create.mock.calls[0][0].messages[0].content).toContain("speeds in km/h");
  });

  it("drops points for unknown findings and repairs missing ones", async () => {
    const create = vi
      .fn<CreateMessage>()
      .mockResolvedValueOnce(toolCall({ ...good, points: [good.points[0], { findingId: "MADE-UP", text: "Brakes are worn." }] }, "toolu_bad"))
      .mockResolvedValueOnce(toolCall({ ...good, points: [...good.points, { findingId: "MADE-UP", text: "Brakes are worn." }] }, "toolu_good"));
    const result = await narrateDrive(request, { mode: "live", createMessage: create, db });
    expect(result.source).toBe("ai");
    expect(result.narration.points.map((p) => p.findingId)).not.toContain("MADE-UP");
    const repair = create.mock.calls[1][0].messages[2].content as Anthropic.ToolResultBlockParam[];
    expect(String(repair[0].content)).toContain("DRIVE-CODE-RETURNED");
  });

  it("asks for a rewrite on a banned word, then falls back after a second bad answer", async () => {
    const bad = { ...good, summary: "Looks like someone tampered with the car." };
    const create = vi.fn<CreateMessage>(async () => toolCall(bad));
    const result = await narrateDrive(request, { mode: "live", createMessage: create, db });
    expect(create).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ source: "template", notice: NARRATE_NOTICES.offline });
  });

  it("caches the answer", async () => {
    const create = vi.fn<CreateMessage>(async () => toolCall(good));
    await narrateDrive(request, { mode: "live", createMessage: create, db });
    expect((await narrateDrive(request, { mode: "live", createMessage: create, db })).cached).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("falls back on an API error", async () => {
    const create = vi.fn<CreateMessage>(async () => {
      throw new Error("boom");
    });
    expect((await narrateDrive(request, { mode: "live", createMessage: create, db })).source).toBe("template");
  });
});
