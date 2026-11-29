// @vitest-environment node
// Protects reading the odometer from a dashboard photo (issue #52): mock mode, the live call shape with a
// stubbed client (never the network), miles to km, unreadable photos, refusals and failures.

import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import type { CreateMessage } from "@/lib/ai/client";
import { ODOMETER_NOTICES, readOdometerPhoto, toSuggestion } from "@/lib/ai/odometer";

const photo = { data: "A".repeat(200), mediaType: "image/jpeg" as const };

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
const reply = (input: unknown) => message([{ type: "tool_use", id: "toolu_1", name: "report_odometer", input }]);
const stub = (res: Anthropic.Message | Error) =>
  vi.fn<CreateMessage>(async () => {
    if (res instanceof Error) throw res;
    return res;
  });

describe("readOdometerPhoto", () => {
  it("mock mode gives the demo reading and never calls the API", async () => {
    const create = stub(new Error("must not be called"));
    const r = await readOdometerPhoto(photo, { mode: "mock", createMessage: create });
    expect(r).toMatchObject({ source: "mock", suggestion: { km: 180890 }, notice: ODOMETER_NOTICES.mock });
    expect(create).not.toHaveBeenCalled();
  });

  it("live mode sends the image with one strict tool and tool_choice auto", async () => {
    const create = stub(reply({ found: true, value: 112400, unit: "mi", confidence: "high", note: "Read the main odometer." }));
    const r = await readOdometerPhoto(photo, { mode: "live", createMessage: create });
    const params = create.mock.calls[0][0];
    expect(params.tool_choice).toEqual({ type: "auto" });
    expect(params.tools).toHaveLength(1);
    expect((params.tools![0] as { strict?: boolean }).strict).toBe(true);
    const content = params.messages[0].content as Anthropic.ContentBlockParam[];
    expect(content[0]).toMatchObject({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo.data } });
    // Miles are converted, and the shown number is kept for the confirm step.
    expect(r).toMatchObject({ source: "ai", suggestion: { km: 180890, shown: 112400, unit: "mi" }, notice: ODOMETER_NOTICES.confirm });
  });

  it("an unreadable photo, a missing tool call or a refusal gives no suggestion", async () => {
    const none = await readOdometerPhoto(photo, { mode: "live", createMessage: stub(reply({ found: false, value: null, unit: null, confidence: "low", note: "No odometer visible." })) });
    expect(none).toMatchObject({ suggestion: null, notice: ODOMETER_NOTICES.unreadable });
    const text = await readOdometerPhoto(photo, { mode: "live", createMessage: stub(message([{ type: "text", text: "112400" }], "end_turn")) });
    expect(text.suggestion).toBeNull();
    const refused = await readOdometerPhoto(photo, { mode: "live", createMessage: stub(message([], "refusal")) });
    expect(refused).toMatchObject({ source: "unavailable", suggestion: null });
  });

  it("an API failure says to type the reading instead", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = await readOdometerPhoto(photo, { mode: "live", createMessage: stub(new Error("network down")) });
    expect(r).toEqual({ source: "unavailable", suggestion: null, notice: ODOMETER_NOTICES.unavailable });
  });
});

describe("toSuggestion", () => {
  it("uses the app's unit when the display shows none, and lowers the confidence", () => {
    expect(toSuggestion({ found: true, value: 1000, unit: null, confidence: "high", note: "" }, "mi")).toMatchObject({ km: 1609, unit: "mi", confidence: "low" });
    expect(toSuggestion({ found: true, value: 0, unit: "km", confidence: "high", note: "" }, "km")).toBeNull();
  });
});
