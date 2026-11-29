// The AI chat about one scanned appraisal (docs/ai.md, contract in docs/api.md). The dealer, or the customer
// at the dealer's side, asks a question; the server adds this car's facts and the stored history and asks
// the model with the appraisal skill's chat task, streaming the answer. The client sends only the new
// question: history lives in chat_messages, so nobody can plant assistant turns.
//
// Never sent to the model: the customer's name, the VIN, any id, the signing key, and for the customer
// audience the dealer's base value and offer math. Read-only: the chat has one tool, which only returns
// follow-up questions. AI problems never become HTTP errors: the reply is a polite fallback with
// source "unavailable".
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { config } from "../config";
import type { Appraisal } from "../db/appraisals";
import { addChatMessage, listChatMessages, type ChatAudience, type ChatSource, type StoredChatMessage } from "../db/chat";
import { getDb, type Db } from "../db/client";
import { formatMoney } from "../money";
import { confidenceForScan } from "../rules/confidence";
import { BANNED_WORDS, FLAG_COPY } from "../rules/copy";
import { scanHeadline } from "../rules/redflags";
import { streamMessage as sdkStreamMessage, zodTool, type StreamMessage } from "./client";
import { fitList, shorten } from "./fit";
import { kbLookup } from "./kb";
import { scrubText } from "./postValidate";
import { vehicleForAi } from "./request";
import { assembleSkill, recentlyReset, type SkillContext } from "./skills/load";
import { notYetAsked, starterSuggestions } from "./suggestions";

export const CHAT_PROMPT_VERSION = "chat-v1";
export const FOLLOW_UP_TOOL_NAME = "suggest_follow_ups";
export const CHAT_MAX_TOKENS = 1_500;
// Chat answers short questions; low effort keeps thinking (which counts toward max_tokens) and latency down.
export const CHAT_EFFORT = "low";
export const CHAT_TIMEOUT_MS = 45_000;
// Messages from the stored conversation sent with each question (about 10 exchanges).
export const CHAT_HISTORY_LIMIT = 20;
export const CHAT_RATE_LIMIT = { messages: 20, windowMs: 60_000 } as const;
const MAX_ANSWER_CHARS = 6_000;
const MAX_FOLLOW_UPS = 3;

export const ChatAudienceSchema = z.enum(["dealer", "customer"]);
export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Type a question.").max(2_000, "Keep the question under 2,000 characters."),
  audience: ChatAudienceSchema.default("dealer"),
});
export type ChatInput = z.infer<typeof ChatRequestSchema>;

export const CHAT_NOTICES = {
  fixture: "Demo mode: this answer is a saved example built from the scan, not a live AI answer.",
  unavailable: "Smart chat is offline right now. Try again in a minute.",
} as const;
export const CHAT_UNAVAILABLE_ANSWER =
  "Sorry, I can't answer that right now. The scan results, red flags and estimate on this appraisal are unchanged and still accurate. Please try again in a minute.";

export type ChatMessageOut = { id: string; role: "user" | "assistant"; content: string; createdAt: string };
export type ChatReply = { message: ChatMessageOut; source: ChatSource; suggestions: string[]; notice: string | null };

export const toMessageOut = (m: StoredChatMessage): ChatMessageOut => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt });

// ---------------------------------------------------------------------------------------------------------
// The car's facts, as the model sees them

const URGENCY_ORDER = { safety: 0, soon: 1, monitor: 2, cosmetic: 3 } as const;

export function chatContext(a: Appraisal, audience: ChatAudience) {
  const scan = a.scan;
  if (!scan) throw new Error("chatContext needs a scan");
  const dealer = audience === "dealer";
  const flags = a.redFlags ?? [];
  const confidence = confidenceForScan(scan, flags);
  const seen = new Set<string>();
  const diagnosis = a.diagnosis?.diagnosis ?? null;
  const estimate = a.estimate;

  return {
    audience,
    units: config.UNITS,
    currency: estimate?.currency ?? config.CURRENCY,
    region: a.region,
    vehicle: vehicleForAi(a),
    odometerKm: a.userOdometerKm,
    odometerFromCarKm: scan.odometer.pidKm,
    checkEngineLight: { on: scan.mil.on, codeCount: scan.mil.dtcCount },
    troubleCodes: scan.dtcs
      .filter((d) => (seen.has(`${d.code}:${d.kind}`) ? false : (seen.add(`${d.code}:${d.kind}`), true)))
      .map((d) => ({ code: d.code, kind: d.kind, description: kbLookup(d.code)?.description ?? null })),
    monitors: Object.fromEntries(Object.entries(scan.monitors).flatMap(([name, m]) => (m ? [[name, m.state]] : []))),
    sinceCleared: { distanceKm: scan.sinceCleared.distanceKm, warmups: scan.sinceCleared.warmups, minutes: scan.sinceCleared.minutes },
    distanceWithLightOnKm: scan.withMil.distanceKm,
    freezeFrame: scan.freezeFrame,
    live: scan.live,
    scanComplete: scan.complete,
    // Titles are dealer wording ("Hidden fault: ..."), so the customer audience gets only the customer text.
    redFlags: flags.map((f) => ({
      id: f.id,
      severity: f.severity,
      ...(dealer ? { title: f.title } : {}),
      text: dealer ? f.dealerText : f.customerText,
      evidence: f.evidence.map((e) => ({ label: e.label, value: e.value })),
    })),
    confidence: dealer ? { level: confidence.level, why: confidence.why } : { level: confidence.level },
    recalls: (a.recalls ?? []).map((r) => ({ component: r.component, summary: shorten(r.summary, 240) })),
    diagnosis: diagnosis
      ? {
          summary: dealer ? diagnosis.summaryForDealer : diagnosis.summaryForCustomer,
          findings: [...diagnosis.findings]
            .sort((x, y) => URGENCY_ORDER[x.urgency] - URGENCY_ORDER[y.urgency])
            .map((f) => ({
              code: f.code,
              kinds: f.kinds,
              title: f.title,
              plainEnglish: f.plainEnglish,
              urgency: f.urgency,
              driveable: f.driveable,
              causes: f.causes.map((c) => ({ title: c.title, likelihood: c.likelihood, confirmBy: c.confirmBy, repair: c.repair, laborHours: c.laborHours })),
            })),
        }
      : null,
    estimate: estimate
      ? {
          totals: estimate.totals,
          lines: estimate.lines.map((l) => ({ code: l.findingCode, label: l.label, low: l.low, expected: l.expected, high: l.high })),
          laborRatePerHour: estimate.laborRate,
        }
      : null,
    // The dealer's offer math: dealer audience only (never for the customer).
    offer: dealer && estimate?.tradeIn ? { base: estimate.tradeIn.base, suggested: estimate.tradeIn.suggested, deduction: estimate.tradeIn.deduction } : null,
  };
}
export type ChatContext = ReturnType<typeof chatContext>;

// Money amounts the answer may contain: only what the facts hold.
export function allowedAmounts(c: ChatContext): Set<number> {
  const out = new Set<number>();
  const add = (n: number) => out.add(Math.round(n));
  if (c.estimate) {
    Object.values(c.estimate.totals).forEach(add);
    c.estimate.lines.forEach((l) => [l.low, l.expected, l.high].forEach(add));
    add(c.estimate.laborRatePerHour);
  }
  if (c.offer) Object.values(c.offer).forEach(add);
  return out;
}

export function chatSkillContext(a: Appraisal): SkillContext {
  const scan = a.scan!;
  return {
    codes: [...new Set(scan.dtcs.map((d) => d.code.toUpperCase()))].sort(),
    recentReset: recentlyReset(scan.sinceCleared) || (a.redFlags ?? []).some((f) => f.id === "RF-CLEARED-RECENT"),
    monitorsIncomplete: Object.values(scan.monitors).some((m) => m?.state === "incomplete"),
    permanentCodes: scan.dtcs.some((d) => d.kind === "permanent"),
    region: a.region,
  };
}

// System prompt: the skill core (cached across every car), the reference sections for this car, then the
// car's facts with a second breakpoint (stable for every question about this car).
export function chatSystem(a: Appraisal, c: ChatContext): { version: string; system: Anthropic.TextBlockParam[] } {
  const skill = assembleSkill("chat", chatSkillContext(a));
  const facts: Anthropic.TextBlockParam = {
    type: "text",
    text: [
      "# This car",
      "",
      `The facts for the one car this conversation is about, as JSON. Distances are km, temperatures °C. Write distances in ${c.units === "metric" ? "kilometres" : "miles (1 mile = 1.609 km)"}, and money in ${c.currency}.`,
      "```json",
      JSON.stringify(c),
      "```",
    ].join("\n"),
    cache_control: { type: "ephemeral" },
  };
  return { version: `${CHAT_PROMPT_VERSION}+${skill.version}`, system: [...skill.system, facts] };
}

// The stored conversation as model turns. A customer question sees only customer turns, so a dealer-only
// answer (offer math, dealer notes) can't leak into it. Fallback and demo answers are left out.
export function historyMessages(rows: StoredChatMessage[], audience: ChatAudience): Anthropic.MessageParam[] {
  const usable = rows.filter((r) => (audience === "dealer" || r.audience === "customer") && (r.role === "user" || r.source === "ai"));
  const recent = usable.slice(-CHAT_HISTORY_LIMIT);
  while (recent[0]?.role === "assistant") recent.shift();
  const out: Anthropic.MessageParam[] = recent.map((r) => ({ role: r.role, content: r.content }));
  // Cache the conversation so far, so each new question only pays full price for itself.
  const last = out.at(-1);
  if (last) out[out.length - 1] = { role: last.role, content: [{ type: "text", text: last.content as string, cache_control: { type: "ephemeral" } }] };
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Checks on the answer (in code, not only in the prompt)

const NEUTRAL: Record<(typeof BANNED_WORDS)[number], string> = {
  tampered: "altered",
  fraud: "wrongdoing",
  hiding: "holding back",
  lied: "misstated",
  scam: "bad deal",
};
const MONEY =
  /(?:(?:CA|C|US)\$|\$)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s?([kK])?(?![\d,])|\b(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s?(?:dollars|CAD|USD)\b/g;
export const UNKNOWN_AMOUNT = "(see the estimate screen)";

function matchCase(word: string, replacement: string): string {
  return word[0] === word[0].toUpperCase() ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;
}

// Removes URLs and part numbers line by line (keeping the Markdown layout), replaces money amounts that
// aren't in the facts, and swaps banned words for neutral ones.
export function cleanAnswer(text: string, allowed: Set<number>): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  let out = text
    .split("\n")
    .map((line) => {
      const { text: clean, removed } = scrubText(line);
      if (removed.length) warnings.push(`Removed ${removed.join(", ")}`);
      return removed.length ? clean : line;
    })
    .join("\n");
  out = out.replace(MONEY, (m, a: string | undefined, k: string | undefined, b: string | undefined) => {
    const n = Number((a ?? b ?? "").replace(/,/g, "")) * (k ? 1000 : 1);
    const ok = [...allowed].some((v) => Math.abs(v - n) <= 1);
    if (ok) return m;
    warnings.push(`Replaced the amount ${m.trim()}, which isn't in the estimate`);
    return UNKNOWN_AMOUNT;
  });
  const banned = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "gi");
  out = out.replace(banned, (w: string) => {
    warnings.push(`Replaced the word "${w}"`);
    return matchCase(w, NEUTRAL[w.toLowerCase() as keyof typeof NEUTRAL]);
  });
  return { text: shorten(out.trim(), MAX_ANSWER_CHARS) as string, warnings };
}

const FollowUpsSchema = z.object({ questions: z.array(z.string().min(1).max(100)).max(MAX_FOLLOW_UPS) });

export function cleanFollowUps(input: unknown, asked: string[]): string[] {
  const fitted = typeof input === "object" && input ? { questions: fitList((input as { questions?: unknown }).questions, MAX_FOLLOW_UPS, 100) } : input;
  const parsed = FollowUpsSchema.safeParse(fitted);
  if (!parsed.success) return [];
  const banned = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");
  const clean = parsed.data.questions.map((q) => q.trim()).filter((q) => q && !banned.test(q) && scrubText(q).removed.length === 0);
  return notYetAsked([...new Set(clean)], asked);
}

// ---------------------------------------------------------------------------------------------------------
// Mock mode: a canned answer built from the facts, streamed in chunks

function driveableAnswer(c: ChatContext): string {
  const worst = c.diagnosis?.findings[0];
  const watch = "Stop and call a mechanic if the check-engine light flashes, the engine shakes or loses power, or the temperature gauge climbs.";
  if (worst) {
    const lead = { yes: "Yes.", "yes-with-caution": "Yes, with caution.", no: "No, not until it's fixed." }[worst.driveable];
    return `${lead} The most urgent finding is ${worst.code} (${worst.title}). ${worst.plainEnglish}\n\n${watch}`;
  }
  if (c.troubleCodes.length) {
    return `The scan alone can't say for sure. It found ${c.troubleCodes.map((d) => d.code).join(", ")}, so run the diagnosis for urgency and driveability.\n\n${watch}`;
  }
  return `Nothing in the scan points to a safety problem: there are no trouble codes.\n\n${watch}`;
}

function costAnswer(c: ChatContext): string {
  if (!c.estimate) return "There's no estimate yet. Choose the repairs on the estimate screen and it will show the cost range.";
  const fm = (n: number) => formatMoney(n, c.currency);
  const t = c.estimate.totals;
  let text = `The estimate puts the repairs at about ${fm(t.expected)}, with a range of ${fm(t.low)} to ${fm(t.high)}.`;
  if (c.offer) text += `\n\nWith a base value of ${fm(c.offer.base)}, the suggested offer is ${fm(c.offer.suggested)}.`;
  return text;
}

function resetAnswer(c: ChatContext): string {
  const flag = c.redFlags.find((f) => f.id === "RF-CLEARED-RECENT");
  if (!flag) return "The fault memory hasn't been reset recently, so the self-tests reflect normal driving.";
  const unfinished = Object.values(c.monitors).some((s) => s === "incomplete");
  return `${FLAG_COPY.clearedRecent.customer(unfinished)}\n\nA re-scan after a few days of normal driving will show whether any fault comes back.`;
}

function rememberAnswer(c: ChatContext): string {
  const permanent = [...new Set(c.troubleCodes.filter((d) => d.kind === "permanent").map((d) => d.code))];
  if (!permanent.length) return "The car doesn't have any codes in permanent memory.";
  return FLAG_COPY.permanentOnly.customer(permanent);
}

function sellerAnswer(c: ChatContext): string {
  const qs = ["Has the car had any repairs or warning lights recently?"];
  if (c.redFlags.some((f) => f.id === "RF-CLEARED-RECENT")) qs.unshift("Was the battery replaced or disconnected recently?");
  const codes = [...new Set(c.troubleCodes.map((d) => d.code))];
  if (codes.length) qs.push(`Are there repair records for ${codes.join(", ")}?`);
  qs.push("Can the car be re-scanned after a few days of normal driving?");
  return `Fair questions to ask:\n\n${qs.map((q) => `- ${q}`).join("\n")}`;
}

function confirmAnswer(c: ChatContext): string {
  const f = c.diagnosis?.findings[0];
  const cause = f?.causes[0];
  if (f && cause) return `For ${f.code}, the most likely cause is ${cause.title.toLowerCase()}. A shop can confirm it by:\n\n${cause.confirmBy.map((s) => `- ${s}`).join("\n")}`;
  const code = c.troubleCodes[0];
  if (code) {
    const causes = kbLookup(code.code)?.commonCauses ?? [];
    return `${code.code} is a symptom, not a diagnosis.${causes.length ? ` Common causes are ${causes.join(", ")}.` : ""} Run the diagnosis for the likely causes and how a shop confirms each one.`;
  }
  return "There are no trouble codes to confirm.";
}

export function mockAnswer(question: string, a: Appraisal, c: ChatContext): string {
  const q = question.toLowerCase();
  if (/\b(safe|drive it|driv(e|ing) home|driveable)\b/.test(q)) return driveableAnswer(c);
  if (/\b(cost|price|how much|expensive|offer)\b/.test(q)) return costAnswer(c);
  if (/\b(clear|cleared|reset|battery)\b/.test(q)) return resetAnswer(c);
  if (/\b(remember|permanent)\b/.test(q)) return rememberAnswer(c);
  if (/\b(seller|ask)\b/.test(q)) return sellerAnswer(c);
  if (/\b(confirm|mechanic|cause)\b/.test(q)) return confirmAnswer(c);
  const headline = scanHeadline(a.scan!, a.redFlags ?? [], c.units);
  return `${c.audience === "dealer" ? headline.dealer : headline.customer}\n\nIn demo mode I answer from the scan data with saved examples. Try one of the suggested questions.`;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function streamCanned(text: string, onDelta: ((t: string) => void) | undefined, delayMs: number): Promise<void> {
  if (!onDelta) return;
  const chunks = text.match(/\S+\s*/g) ?? [text];
  for (let i = 0; i < chunks.length; i += 3) {
    onDelta(chunks.slice(i, i + 3).join(""));
    if (delayMs > 0) await sleep(delayMs);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Rate limit: in memory, per appraisal (one server process is enough for the demo)

const recent = new Map<string, number[]>();

export function takeChatSlot(appraisalId: string, nowMs: number = Date.now()): boolean {
  const kept = (recent.get(appraisalId) ?? []).filter((t) => nowMs - t < CHAT_RATE_LIMIT.windowMs);
  if (kept.length >= CHAT_RATE_LIMIT.messages) {
    recent.set(appraisalId, kept);
    return false;
  }
  kept.push(nowMs);
  recent.set(appraisalId, kept);
  return true;
}

export function resetChatRateLimits(): void {
  recent.clear();
}

// ---------------------------------------------------------------------------------------------------------
// One question, one answer

export type ChatOptions = {
  mode?: "mock" | "live";
  streamMessage?: StreamMessage;
  // Each piece of answer text as it arrives (SSE delta events). The stored message in the reply is final.
  onDelta?: (text: string) => void;
  onUsage?: (usage: Anthropic.Usage) => void;
  db?: Db;
  now?: () => Date;
  timeoutMs?: number;
  mockChunkDelayMs?: number;
};

type Answer = { text: string; source: ChatSource; followUps: string[]; notice: string | null };

async function liveAnswer(a: Appraisal, input: ChatInput, history: StoredChatMessage[], asked: string[], opts: ChatOptions): Promise<Answer> {
  const context = chatContext(a, input.audience);
  const { version, system } = chatSystem(a, context);
  const tool = zodTool(
    FOLLOW_UP_TOOL_NAME,
    "Offer up to three short follow-up questions the person might ask next about this car. Call it once, after the answer.",
    FollowUpsSchema,
  );
  const params = {
    model: config.AI_MODEL_CHAT,
    max_tokens: CHAT_MAX_TOKENS,
    system,
    tools: [tool],
    tool_choice: { type: "auto" },
    messages: [...historyMessages(history, input.audience), { role: "user", content: input.message }],
    // Not in SDK 0.52's types yet; the API reads it.
    output_config: { effort: CHAT_EFFORT },
  } as Anthropic.MessageStreamParams;

  const response = await (opts.streamMessage ?? sdkStreamMessage)(params, {
    signal: AbortSignal.timeout(opts.timeoutMs ?? CHAT_TIMEOUT_MS),
    timeoutMs: opts.timeoutMs ?? CHAT_TIMEOUT_MS,
    onText: (t) => opts.onDelta?.(t),
  });
  if (response.usage) opts.onUsage?.(response.usage);
  if (response.stop_reason === "refusal") throw new Error("the model declined the request");

  const raw = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  if (!raw.trim()) throw new Error(`no answer text (stop_reason ${response.stop_reason})`);
  if (response.stop_reason === "max_tokens") console.warn(`[ai] chat answer hit max_tokens (${version}); keeping the text so far`);
  const { text, warnings } = cleanAnswer(raw, allowedAmounts(context));
  if (warnings.length) console.warn(`[ai] chat answer fixed: ${warnings.join("; ")}`);
  const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === FOLLOW_UP_TOOL_NAME);
  return { text, source: "ai", followUps: cleanFollowUps(toolUse?.input, asked), notice: null };
}

export async function answerChat(a: Appraisal, input: ChatInput, opts: ChatOptions = {}): Promise<ChatReply> {
  if (!a.scan) throw new Error("answerChat needs a scan");
  const db = opts.db ?? getDb();
  const now = opts.now ?? (() => new Date());
  const mode = opts.mode ?? config.AI_MODE;

  const history = listChatMessages(a.id, db);
  const asked = [...history.filter((m) => m.role === "user").map((m) => m.content), input.message];
  addChatMessage({ appraisalId: a.id, role: "user", content: input.message, source: null, audience: input.audience }, now(), db);

  let answer: Answer;
  if (mode === "mock") {
    const text = mockAnswer(input.message, a, chatContext(a, input.audience));
    await streamCanned(text, opts.onDelta, opts.mockChunkDelayMs ?? 0);
    answer = { text, source: "fixture", followUps: [], notice: CHAT_NOTICES.fixture };
  } else {
    try {
      answer = await liveAnswer(a, input, history, asked, opts);
    } catch (err) {
      const detail = err instanceof Error ? `${err.name}: ${err.message}` : "unknown error";
      console.warn(`[ai] chat answer failed (${detail}); sending the fallback`);
      answer = { text: CHAT_UNAVAILABLE_ANSWER, source: "unavailable", followUps: [], notice: CHAT_NOTICES.unavailable };
    }
  }

  const stored = addChatMessage({ appraisalId: a.id, role: "assistant", content: answer.text, source: answer.source, audience: input.audience }, now(), db);
  const suggestions = (answer.followUps.length ? answer.followUps : notYetAsked(starterSuggestions(a), asked)).slice(0, MAX_FOLLOW_UPS);
  return { message: toMessageOut(stored), source: answer.source, suggestions, notice: answer.notice };
}
