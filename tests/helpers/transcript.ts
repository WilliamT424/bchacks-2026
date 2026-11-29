// Golden ELM327 transcripts (PLAN.md Appendix B, tests/fixtures/raw/*.txt).
// A line starting with ">" is a command; the lines after it, up to the next command, are the adapter's answer.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface Exchange {
  command: string;
  response: string;
}

export function loadTranscript(name: string): Exchange[] {
  // Vitest runs from the repo root; under jsdom, import.meta.url is not a file URL.
  const path = join(process.cwd(), "tests", "fixtures", "raw", name);
  const exchanges: Exchange[] = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (line.startsWith(">")) exchanges.push({ command: line.slice(1).trim(), response: "" });
    else if (line.trim() && exchanges.length > 0) {
      const last = exchanges[exchanges.length - 1];
      last.response = last.response ? `${last.response}\n${line.trim()}` : line.trim();
    }
  }
  return exchanges;
}

/** The answer to the first occurrence of `command` in a transcript. */
export function answerTo(exchanges: Exchange[], command: string): string {
  const found = exchanges.find((e) => e.command === command);
  if (!found) throw new Error(`Transcript has no ${command}`);
  return found.response;
}
