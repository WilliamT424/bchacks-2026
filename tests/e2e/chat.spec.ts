// The AI chat end to end in demo mode (docs/api.md, docs/ai.md), for the hero demo car: the API read the way the
// chat screen reads it (fetch + a stream reader in the browser), then the chat screen itself. Mock mode: no API
// key, no paid call.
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

test("the chat screen: a starter question from findings, a typed question, and the history after a reload", async ({ page, request }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const created = await request.post("/api/demo/appraisals", { data: { scenarioId: "cleared-jetta" } });
  const { id } = (await created.json()) as { id: string };

  // Findings offers the chat, with starter questions built from this scan.
  await page.goto(`/appraisal/${id}/findings`);
  await expect(page.getByRole("heading", { name: "Ask about this car" })).toBeVisible();
  await page.getByRole("link", { name: "Why does the car still remember P0420?" }).click();

  // The question is asked on arrival and taken out of the address, so a reload can't ask it twice.
  await expect(page).toHaveURL(new RegExp(`/appraisal/${id}/chat$`));
  await expect(page.getByRole("heading", { level: 1, name: "Ask about this car" })).toBeVisible();
  const conversation = page.getByRole("list", { name: "Conversation" });
  await expect(conversation.getByText("Why does the car still remember P0420?")).toBeVisible();
  await expect(conversation.getByText(/still remembers/)).toBeVisible();
  // Mock mode says its answers are saved examples, never live AI.
  await expect(page.getByText(/^Demo mode: this answer is a saved example/)).toBeVisible();
  await expect(page.getByText("Demo data, not a real vehicle.")).toBeVisible();

  // A typed question, sent with Enter.
  const box = page.getByLabel("Your question about this car");
  await box.fill("Is it safe to drive?");
  await box.press("Enter");
  await expect(conversation.getByRole("listitem").filter({ hasText: "AI answer" })).toHaveCount(2);
  // Clear is off while an answer streams in, so this waits for the whole answer.
  await expect(page.getByRole("button", { name: "Clear", exact: true })).toBeEnabled();
  await expect(box).toHaveValue("");

  // The server keeps the conversation.
  await page.reload();
  await expect(page.getByRole("list", { name: "Conversation" }).getByText("Is it safe to drive?")).toBeVisible();
  const history = (await (await request.get(`/api/appraisals/${id}/chat`)).json()) as { messages: Array<{ role: string }> };
  expect(history.messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);

  // The repairs screen links to the chat too.
  await page.goto(`/appraisal/${id}/diagnosis`);
  await page.getByRole("link", { name: "Ask a question" }).click();
  await expect(page).toHaveURL(new RegExp(`/appraisal/${id}/chat$`));

  expect(pageErrors).toEqual([]);
});
