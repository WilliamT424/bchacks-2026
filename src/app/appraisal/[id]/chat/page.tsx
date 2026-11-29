"use client";

// The AI chat about one scanned car (docs/api.md, docs/ai.md). The server keeps the conversation and checks
// every answer; this page sends one question at a time and shows the answer as it streams in.
import { ArrowUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { askChat } from "@/components/chatStream";
import { chatBlocks, type ChatSpan } from "@/components/chatText";
import { ErrorState, Loading, navButton, Notice, PageShell, primaryButton, Spinner } from "@/components/ui";
import type { ChatMessageOut } from "@/lib/ai/chat";
import type { Appraisal } from "@/lib/db/appraisals";

const MAX_QUESTION_CHARS = 2000;

type Conversation = { messages: ChatMessageOut[]; suggestions: string[] };

// A question passed in the address (the starter questions on the findings and repairs screens). It is taken
// out of the address straight away, so a reload doesn't ask it again.
function takeQuestionFromAddress(): string | null {
  const question = new URLSearchParams(window.location.search).get("q");
  if (question !== null) window.history.replaceState(null, "", window.location.pathname);
  return question;
}

function Spans({ spans }: { spans: ChatSpan[] }) {
  return spans.map((span, i) => (span.bold ? <strong key={i}>{span.text}</strong> : span.text));
}

function Bubble({ role, text, busy = false }: { role: ChatMessageOut["role"]; text: string; busy?: boolean }) {
  const mine = role === "user";
  return (
    <li className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
      {/* Who is speaking is a word, not only a side and a colour. */}
      <span className="mb-1 px-1 text-[13px] font-semibold text-muted">{mine ? "You" : "AI answer"}</span>
      <div className={`max-w-[88%] break-words rounded-[20px] px-4 py-2.5 text-[17px] leading-[23px] ${mine ? "bg-accent-fill text-on-accent" : "bg-surface"}`}>
        {busy && text === "" ? (
          <span className="flex items-center gap-2.5 text-[15px] text-muted">
            <Spinner />
            Reading the scan…
          </span>
        ) : (
          <div className="space-y-2.5">
            {chatBlocks(text).map((block, i) =>
              block.kind === "list" ? (
                <ul key={i} className="list-disc space-y-1 pl-5">
                  {block.items.map((item, j) => (
                    <li key={j}>
                      <Spans spans={item} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p key={i} className="whitespace-pre-line">
                  <Spans spans={block.spans} />
                </p>
              ),
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const [appraisal, setAppraisal] = useState<Appraisal | null>(null);
  const [messages, setMessages] = useState<ChatMessageOut[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<ApiFailure | null>(null);
  // The question being answered and the answer so far.
  const [pending, setPending] = useState<{ question: string; answer: string } | null>(null);
  const [askError, setAskError] = useState<ApiFailure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // What a screen reader hears: the finished answer once, not every streamed word.
  const [spoken, setSpoken] = useState("");
  const [draft, setDraft] = useState("");
  const loading = useRef(false);
  const asking = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = useCallback(
    async (text: string) => {
      const question = text.trim().slice(0, MAX_QUESTION_CHARS);
      // One question at a time: a double tap must not ask (and pay for) the same thing twice.
      if (!question || asking.current) return;
      asking.current = true;
      setAskError(null);
      setNotice(null);
      setDraft("");
      setPending({ question, answer: "" });
      setSpoken("Getting an answer…");
      try {
        const reply = await askChat(id, question, (delta) => setPending((p) => p && { ...p, answer: p.answer + delta }));
        setMessages((list) => [
          ...list,
          { id: `question-${reply.message.id}`, role: "user", content: question, createdAt: reply.message.createdAt },
          reply.message,
        ]);
        setSuggestions(reply.suggestions);
        setNotice(reply.notice);
        setSpoken(`AI answer: ${reply.message.content}`);
      } catch (err) {
        setAskError(asFailure(err));
        setSpoken("");
        setDraft(question);
      } finally {
        setPending(null);
        asking.current = false;
      }
    },
    [id],
  );

  const load = useCallback(async () => {
    // Development runs effects twice; one load is enough, and a starter question must be asked once.
    if (loading.current) return;
    loading.current = true;
    setLoadError(null);
    const starter = takeQuestionFromAddress();
    try {
      const [car, chat] = await Promise.all([api<Appraisal>(`/appraisals/${id}`), api<Conversation>(`/appraisals/${id}/chat`)]);
      setAppraisal(car);
      setMessages(chat.messages);
      setSuggestions(chat.suggestions);
      if (starter && car.scan) void ask(starter);
    } catch (err) {
      setLoadError(asFailure(err));
    } finally {
      loading.current = false;
    }
  }, [id, ask]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the newest words in view while an answer streams in.
  const shown = messages.length + (pending ? pending.answer.length + 1 : 0);
  useEffect(() => {
    if (shown > 0) end.current?.scrollIntoView({ block: "end" });
  }, [shown]);

  async function clear() {
    if (!window.confirm("Clear this conversation? The scan and the report stay as they are.")) return;
    try {
      await api(`/appraisals/${id}/chat`, "DELETE");
      setNotice(null);
      await load();
    } catch (err) {
      setAskError(asFailure(err));
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }

  const back = { href: `/appraisal/${id}/findings`, label: "Findings" };
  const title = "Ask about this car";

  if (loadError || !appraisal) {
    return (
      <PageShell title={title} back={back}>
        {loadError ? <ErrorState error={loadError} onRetry={load} /> : <Loading label="Loading the conversation…" />}
      </PageShell>
    );
  }

  if (!appraisal.scan) {
    return (
      <PageShell title={title} back={back}>
        <div className="rounded-lg bg-surface p-4">
          <p className="text-[17px]">There is no scan to ask about yet.</p>
          <Link href={`/appraisal/${id}/connect`} className={`${primaryButton} mt-4 w-full`}>
            Scan the car
          </Link>
        </div>
      </PageShell>
    );
  }

  const { vehicle } = appraisal;
  const busy = pending !== null;
  const empty = messages.length === 0 && !busy;

  return (
    <PageShell
      title={title}
      subtitle={
        <>
          {vehicle && <span className="block">{`${vehicle.year} ${vehicle.make} ${vehicle.model}`}</span>}
          AI answers come from this car&apos;s scan, red flags and estimate. The AI only reads: it can&apos;t change the car, the scan or the
          report.
        </>
      }
      back={back}
      action={
        messages.length > 0 && (
          <button type="button" onClick={clear} disabled={busy} className={navButton}>
            <Trash2 size={18} aria-hidden />
            Clear
          </button>
        )
      }
      footer={
        <div>
          <form onSubmit={submit} className="glass flex items-center gap-2 rounded-full py-1.5 pl-5 pr-1.5 focus-within:shadow-[0_0_0_2px_var(--accent)]">
            <label htmlFor="chat-question" className="sr-only">
              Your question about this car
            </label>
            <input
              id="chat-question"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_QUESTION_CHARS}
              placeholder="Ask about this car"
              autoComplete="off"
              enterKeyHint="send"
              className="min-h-11 min-w-0 flex-1 bg-transparent text-[17px] text-fg outline-none placeholder:text-faint"
            />
            <button
              type="submit"
              aria-label="Send question"
              disabled={busy || draft.trim() === ""}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-on-accent transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Spinner /> : <ArrowUp size={22} strokeWidth={2.5} aria-hidden />}
            </button>
          </form>
        </div>
      }
    >
      {appraisal.scan.transport === "mock" && <Notice tone="warn">Demo data, not a real vehicle.</Notice>}

      {empty && (
        <div className="rounded-lg bg-surface p-4">
          <p className="text-[17px]">Ask anything about this scan.</p>
          <p className="mt-1 text-[15px] leading-[21px] text-muted">For example what a code means, whether the car is safe to drive, or what to ask the seller.</p>
        </div>
      )}

      {!empty && (
        <ol aria-label="Conversation" className="space-y-4">
          {messages.map((message) => (
            <Bubble key={message.id} role={message.role} text={message.content} />
          ))}
          {pending && (
            <>
              <Bubble role="user" text={pending.question} />
              <Bubble role="assistant" text={pending.answer} busy />
            </>
          )}
        </ol>
      )}

      <p role="status" className="sr-only">
        {spoken}
      </p>

      {notice && <Notice tone="info">{notice}</Notice>}
      {askError && (
        <Notice tone="bad" role="alert">
          {askError.message} {askError.action}
        </Notice>
      )}

      {!busy && suggestions.length > 0 && (
        <ul aria-label="Suggested questions" className="flex flex-wrap gap-2">
          {suggestions.map((question) => (
            <li key={question}>
              <button
                type="button"
                onClick={() => void ask(question)}
                className="min-h-11 rounded-[22px] bg-accent-soft px-4 py-2 text-left text-[15px] font-medium leading-5 text-accent transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_24%,transparent)]"
              >
                {question}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div ref={end} aria-hidden className="scroll-mb-32" />
    </PageShell>
  );
}
