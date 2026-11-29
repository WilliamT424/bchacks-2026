// The chat screen's two helpers: reading the streamed answer (server-sent events on the POST response) and
// turning an answer's light Markdown into blocks. No network: fetch is a stub.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiFailure } from "@/components/api";
import { askChat, takeEvents } from "@/components/chatStream";
import { chatBlocks, chatSpans } from "@/components/chatText";

const reply = {
  message: { id: "M1", role: "assistant", content: "Yes, with caution.", createdAt: "2026-11-29T10:00:00.000Z" },
  source: "fixture",
  suggestions: ["What will the repair cost?"],
  notice: null,
};
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function streamOf(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { "content-type": "text/event-stream" } });
}

afterEach(() => vi.unstubAllGlobals());

describe("takeEvents", () => {
  it("returns the complete events and keeps the unfinished tail", () => {
    const { events, rest } = takeEvents(`${sse("delta", { text: "Yes, " })}event: delta\ndata: {"te`);
    expect(events).toEqual([{ event: "delta", data: { text: "Yes, " } }]);
    expect(rest).toBe('event: delta\ndata: {"te');
  });

  it("skips a block it can't read", () => {
    expect(takeEvents(": keep-alive\n\nevent: delta\ndata: not json\n\n").events).toEqual([]);
  });
});

describe("askChat", () => {
  it("passes on each piece of the answer and resolves with the stored reply", async () => {
    // The first event is cut in the middle, as a network read can be.
    const whole = sse("delta", { text: "Yes, " }) + sse("delta", { text: "with caution." }) + sse("done", reply);
    const fetchStub = vi.fn().mockResolvedValue(streamOf([whole.slice(0, 20), whole.slice(20)]));
    vi.stubGlobal("fetch", fetchStub);
    const pieces: string[] = [];

    await expect(askChat("A1", "Is it safe to drive?", (text) => pieces.push(text))).resolves.toEqual(reply);

    expect(pieces).toEqual(["Yes, ", "with caution."]);
    const [url, init] = fetchStub.mock.calls[0];
    expect(url).toBe("/api/appraisals/A1/chat");
    expect(init.headers.accept).toBe("text/event-stream");
    // Only the new question goes up: the server holds the conversation.
    expect(JSON.parse(init.body)).toEqual({ message: "Is it safe to drive?" });
  });

  it("turns an HTTP error into the catalog's message and action", async () => {
    const body = { error: { code: "chat_rate_limited", message: "That's a lot of questions in a short time.", action: "Wait a minute, then ask again." } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body, { status: 429 })));
    const failure = await askChat("A1", "Hi", () => {}).catch((err) => err);
    expect(failure).toBeInstanceOf(ApiFailure);
    expect(failure).toMatchObject({ code: "chat_rate_limited", message: body.error.message, action: body.error.action });
  });

  it("fails on a streamed error event, and when the stream ends without an answer", async () => {
    const error = { error: { code: "chat_unavailable", message: "Smart chat is offline right now.", action: "Try again in a minute." } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamOf([sse("delta", { text: "Yes" }), sse("error", error)])));
    await expect(askChat("A1", "Hi", () => {})).rejects.toMatchObject({ code: "chat_unavailable" });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(streamOf([sse("delta", { text: "Yes" })])));
    await expect(askChat("A1", "Hi", () => {})).rejects.toMatchObject({ code: "internal_error" });
  });

  it("says the server can't be reached when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(askChat("A1", "Hi", () => {})).rejects.toMatchObject({ code: "offline" });
  });
});

describe("chatBlocks", () => {
  it("splits paragraphs and bullet lists, and marks bold text", () => {
    expect(chatBlocks("The scan shows **P0420** in permanent memory.\n\nAsk the seller:\n- When was the battery changed?\n- Any **exhaust** work?")).toEqual([
      { kind: "paragraph", spans: [{ text: "The scan shows ", bold: false }, { text: "P0420", bold: true }, { text: " in permanent memory.", bold: false }] },
      { kind: "paragraph", spans: [{ text: "Ask the seller:", bold: false }] },
      {
        kind: "list",
        items: [
          [{ text: "When was the battery changed?", bold: false }],
          [{ text: "Any ", bold: false }, { text: "exhaust", bold: true }, { text: " work?", bold: false }],
        ],
      },
    ]);
  });

  it("keeps anything else as plain text, including HTML and a half-streamed bold marker", () => {
    expect(chatSpans("<b>hi</b> and **half")).toEqual([{ text: "<b>hi</b> and **half", bold: false }]);
    expect(chatBlocks("")).toEqual([]);
  });
});
