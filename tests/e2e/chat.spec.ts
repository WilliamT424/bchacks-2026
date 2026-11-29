// The AI chat end to end in demo mode (docs/api.md, AI handoff §9): for the hero demo car, starter chips, then
// a question streamed the way the frontend will read it (fetch + a stream reader in the browser), ending with
// the stored message and follow-up suggestions. Mock mode: no API key, no paid call.
import { expect, test } from "@playwright/test";

type Done = { message: { role: string; content: string }; source: string; suggestions: string[]; notice: string | null };

test("hero demo car: chips, a streamed answer and follow-ups", async ({ page, request }) => {
  const created = await request.post("/api/demo/appraisals", { data: { scenarioId: "cleared-jetta" } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const chips = (await (await request.get(`/api/appraisals/${id}/suggestions`)).json()) as { suggestions: string[] };
  expect(chips.suggestions).toContain("Why does the car still remember P0420?");

  await page.goto("/");
  const result = await page.evaluate(async (appraisalId) => {
    const res = await fetch(`/api/appraisals/${appraisalId}/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify({ message: "Why does the car still remember P0420?" }),
    });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let reads = 0;
    let streamed = "";
    let done: unknown = null;
    const events: string[] = [];
    for (;;) {
      const { value, done: finished } = await reader.read();
      if (finished) break;
      reads++;
      buffer += decoder.decode(value, { stream: true });
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const event = /^event: (.+)$/m.exec(block)?.[1] ?? "";
        const data = JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? "null");
        events.push(event);
        if (event === "delta") streamed += data.text;
        if (event === "done") done = data;
      }
    }
    return { status: res.status, type: res.headers.get("content-type"), reads, events, streamed, done };
  }, id);

  expect(result.status).toBe(200);
  expect(result.type).toContain("text/event-stream");
  expect(result.reads).toBeGreaterThan(1); // arrived in pieces, not one body
  expect(result.events.at(-1)).toBe("done");
  expect(result.events.filter((e) => e === "delta").length).toBeGreaterThan(1);
  const done = result.done as Done;
  expect(done.source).toBe("fixture");
  expect(done.message.content).toBe(result.streamed);
  expect(done.message.content).toMatch(/still remembers/);
  expect(done.suggestions.length).toBeGreaterThan(0);
  expect(done.suggestions).not.toContain("Why does the car still remember P0420?");

  const history = (await (await request.get(`/api/appraisals/${id}/chat`)).json()) as { messages: Array<{ role: string }> };
  expect(history.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
});
