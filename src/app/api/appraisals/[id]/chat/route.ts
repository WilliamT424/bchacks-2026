// The AI chat about one appraisal (dealer routes, PIN gate). Contract in docs/api.md, design in docs/ai.md.
//   GET    → { messages, suggestions }: the conversation so far and starter chips.
//   POST   { message, audience? } → one answer, whole (JSON) or streamed (Accept: text/event-stream: delta
//          events, then done with the stored message; error only if the server itself fails mid-stream).
//   DELETE → 204: clears the conversation.
// Request problems are normal HTTP errors; AI problems never are (source "unavailable" with a fallback).
import { answerChat, ChatRequestSchema, takeChatSlot, toMessageOut } from "@/lib/ai/chat";
import { notYetAsked, starterSuggestions } from "@/lib/ai/suggestions";
import { getAppraisal } from "@/lib/db/appraisals";
import { clearChat, listChatMessages } from "@/lib/db/chat";
import { apiError, errorBody, handler, json, notFound, readJson, requirePin } from "../../../_lib/http";

export const dynamic = "force-dynamic";

// Mock mode streams its canned answer a few words at a time, so the streaming UI can be built without a key.
const MOCK_CHUNK_DELAY_MS = 25;

function loadAppraisal(req: Request, id: string) {
  requirePin(req);
  const appraisal = getAppraisal(id);
  if (!appraisal) throw notFound();
  return appraisal;
}

export const GET = handler<{ id: string }>(async (req, { id }) => {
  const appraisal = loadAppraisal(req, id);
  const messages = listChatMessages(id);
  const asked = messages.filter((m) => m.role === "user").map((m) => m.content);
  return json({ messages: messages.map(toMessageOut), suggestions: notYetAsked(starterSuggestions(appraisal), asked) });
});

export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  loadAppraisal(req, id);
  clearChat(id);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
});

export const POST = handler<{ id: string }>(async (req, { id }) => {
  const appraisal = loadAppraisal(req, id);
  const input = await readJson(req, ChatRequestSchema);
  if (!appraisal.scan) throw apiError("scan_required", "Scan the car before asking about it.");
  if (!takeChatSlot(id)) throw apiError("chat_rate_limited");

  if (!(req.headers.get("accept") ?? "").includes("text/event-stream")) {
    return json(await answerChat(appraisal, input));
  }

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: string, data: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          open = false; // The client went away; the answer is still stored for GET.
        }
      };
      try {
        const reply = await answerChat(appraisal, input, { onDelta: (text) => send("delta", { text }), mockChunkDelayMs: MOCK_CHUNK_DELAY_MS });
        send("done", reply);
      } catch (err) {
        console.error("[chat] stream failed", err);
        send("error", errorBody(apiError("chat_unavailable")));
      } finally {
        if (open) controller.close();
      }
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  });
});
