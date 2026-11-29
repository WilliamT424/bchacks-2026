// Asks the chat about one car a question and reads the streamed answer (docs/api.md): server-sent events on
// the POST response, read with fetch and a stream reader because EventSource can't POST.
import type { ChatReply } from "@/lib/ai/chat";
import { ApiFailure } from "./api";

export type ChatEvent = { event: string; data: unknown };

type ErrorBody = { error?: { code?: string; message?: string; action?: string | null } } | null;

const failure = (body: ErrorBody) =>
  new ApiFailure(body?.error?.message ?? "Something went wrong.", body?.error?.code ?? "internal_error", body?.error?.action ?? null);

/** Takes the complete events off the front of the buffer. `rest` is the unfinished tail, to keep for the next read. */
export function takeEvents(buffer: string): { events: ChatEvent[]; rest: string } {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: ChatEvent[] = [];
  for (const block of blocks) {
    const event = /^event: (.+)$/m.exec(block)?.[1];
    const data = /^data: (.+)$/m.exec(block)?.[1];
    if (!event || data === undefined) continue;
    try {
      events.push({ event, data: JSON.parse(data) });
    } catch {
      // A block that isn't JSON is not one of ours; the answer still ends with `done` or `error`.
    }
  }
  return { events, rest };
}

/** Sends one question. `onText` gets each piece of the answer as it arrives; the result is the stored answer. */
export async function askChat(appraisalId: string, message: string, onText: (delta: string) => void): Promise<ChatReply> {
  let res: Response;
  try {
    res = await fetch(`/api/appraisals/${appraisalId}/chat`, {
      method: "POST",
      cache: "no-store",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify({ message }),
    });
  } catch {
    throw new ApiFailure("Can't reach the server.", "offline", "Check the connection and try again.");
  }
  if (!res.ok || !res.body) throw failure(await res.json().catch(() => null));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch {
      throw new ApiFailure("The connection dropped before the answer finished.", "offline", "Check the connection and ask again.");
    }
    if (chunk.done) break;
    const taken = takeEvents(buffer + decoder.decode(chunk.value, { stream: true }));
    buffer = taken.rest;
    for (const { event, data } of taken.events) {
      if (event === "delta") onText((data as { text: string }).text);
      if (event === "done") return data as ChatReply;
      if (event === "error") throw failure(data as ErrorBody);
    }
  }
  throw new ApiFailure("The answer stopped before it finished.", "internal_error", "Ask again.");
}
