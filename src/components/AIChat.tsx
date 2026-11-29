"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function AIChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

    return createPortal(
    <>
      {/* Floating chat button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Open AI assistant"
        className="absolute right-6 top-6 z-50 flex h-12 w-12 items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition-all duration-200 hover:border-[var(--peach)] hover:bg-[var(--surface-2)] hover:text-[var(--peach)] hover:shadow-[0_0_20px_rgba(255,190,120,0.12)]"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.9L3 21l1.9-4.5A8.5 8.5 0 1 1 21 11.5Z" />
          <path d="M8 10h8" />
          <path d="M8 13h5" />
        </svg>

        <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 border border-[var(--bg)] bg-[var(--peach)]" />
      </button>

      {/* Chat window */}
      {isOpen && (
        <div className="ai-chat-panel fixed right-6 top-24 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)] px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center border border-[var(--peach)] text-[var(--peach)]">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-4-.9L3 21l1.9-4.5A8.5 8.5 0 1 1 21 11.5Z" />
                </svg>
              </div>

              <div>
                <p className="font-mono-code text-xs tracking-wider text-[var(--text)]">
                  TRADE-IN TRUTH AI
                </p>
                <p className="mt-1 font-mono-code text-[9px] tracking-widest text-[var(--text-muted)]">
                  VEHICLE ASSISTANT
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
              className="flex h-8 w-8 items-center justify-center text-[var(--text-muted)] transition-colors hover:text-[var(--peach)]"
            >
              ×
            </button>
          </div>

          {/* Chat content */}
          <div className="flex min-h-[300px] flex-col px-5 py-6">
            <div className="mb-5 flex items-center gap-2 font-mono-code text-[9px] tracking-widest text-[var(--text-muted)]">
              <span className="h-1.5 w-1.5 bg-[var(--peach)]" />
              SYSTEM READY
            </div>

            <div className="border-l-2 border-[var(--peach)] pl-4">
              <p className="text-lg font-semibold text-[var(--text)]">
                Need a second opinion?
              </p>

              <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
                Ask about vehicle diagnostics, fault codes, repair estimates,
                or what your inspection results actually mean.
              </p>
            </div>

            <div className="mt-6 space-y-2">
              <p className="mb-3 font-mono-code text-[9px] tracking-widest text-[var(--text-muted)]">
                SUGGESTED QUESTIONS
              </p>

              {[
                "What does a fault code mean?",
                "Is this car worth buying?",
                "Explain my inspection results",
              ].map((question) => (
                <button
                  key={question}
                  className="w-full border border-[var(--border)] px-3 py-3 text-left text-xs text-[var(--text-muted)] transition-all hover:border-[var(--peach)] hover:text-[var(--peach)]"
                >
                  <span className="mr-2 text-[var(--peach)]">↗</span>
                  {question}
                </button>
              ))}
            </div>
          </div>

          {/* Input area */}
          <div className="border-t border-[var(--border)] p-4">
            <div className="flex items-center border border-[var(--border)] bg-[var(--bg)]">
              <input
                type="text"
                disabled
                placeholder="AI connection coming soon..."
                className="min-w-0 flex-1 bg-transparent px-3 py-3 text-xs text-[var(--text)] outline-none placeholder:text-[var(--text-faint)]"
              />

              <button
                disabled
                className="flex h-10 w-10 items-center justify-center text-[var(--text-faint)]"
              >
                →
              </button>
            </div>

            <p className="mt-2 font-mono-code text-[9px] text-[var(--text-faint)]">
              AI RESPONSES WILL BE AVAILABLE SOON
            </p>
          </div>
        </div>
      )}
        </>,
    document.body
  );
}