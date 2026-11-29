"use client";
// The way into the AI chat about this car, shown on the findings and repairs screens. The starter questions
// come from rules on the server (no AI call), and tapping one opens the chat with that question asked.
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Panel, tintedButton } from "./ui";

const MAX_STARTERS = 2;

export function AskAboutCar({ appraisalId }: { appraisalId: string }) {
  const [starters, setStarters] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    api<{ suggestions: string[] }>(`/appraisals/${appraisalId}/suggestions`)
      .then((r) => {
        if (!cancelled) setStarters(r.suggestions.slice(0, MAX_STARTERS));
      })
      // The starter questions are a shortcut; without them the button below still opens the chat.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appraisalId]);

  const chat = `/appraisal/${appraisalId}/chat`;
  return (
    <Panel title="Ask about this car" note="AI answers come from this scan. The AI only reads: it can't change the car, the scan or the report.">
      <p className="text-[15px] leading-[21px] text-muted">Plain-English answers about the codes, the warning signs and what to ask the seller.</p>
      {starters.length > 0 && (
        <ul aria-label="Suggested questions" className="mt-3 space-y-2">
          {starters.map((question) => (
            <li key={question}>
              <Link
                href={`${chat}?q=${encodeURIComponent(question)}`}
                className="flex min-h-11 items-center rounded-md bg-surface-2 px-3.5 py-2.5 text-[15px] leading-5 text-accent transition-colors hover:bg-fill"
              >
                {question}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href={chat} className={`${tintedButton} mt-4 w-full`}>
        <MessageCircle size={20} aria-hidden />
        Ask a question
      </Link>
    </Panel>
  );
}
