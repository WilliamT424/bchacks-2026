// Starter question chips for the chat about one appraisal (docs/ai.md, docs/api.md). Built from rules, never
// from the AI, so they are instant and free. 3 to 5 questions once the car is scanned; none before a scan,
// because the chat needs one (POST answers 409 scan_required).
import "server-only";
import type { Appraisal } from "../db/appraisals";

export const MAX_SUGGESTIONS = 5;

export const ALWAYS = ["Is it safe to drive?", "What should I ask the seller?"] as const;
// Third chip for a car with nothing specific to ask about (a clean scan), so there are always at least 3.
export const CLEAN_CAR_QUESTION = "What can't a scan like this check?";

const KIND_ORDER = { stored: 0, pending: 1, permanent: 2 } as const;

export function starterSuggestions(a: Pick<Appraisal, "scan" | "redFlags" | "estimate">): string[] {
  const scan = a.scan;
  if (!scan) return [];
  const dtcs = [...scan.dtcs].sort((x, y) => KIND_ORDER[x.kind] - KIND_ORDER[y.kind]);
  const permanent = dtcs.find((d) => d.kind === "permanent")?.code;
  const firstCode = dtcs[0]?.code;

  // In priority order: the most specific questions first.
  const specific: string[] = [];
  if ((a.redFlags ?? []).some((f) => f.id === "RF-CLEARED-RECENT")) specific.push("What does 'codes cleared recently' mean for this car?");
  if (permanent) specific.push(`Why does the car still remember ${permanent}?`);
  if (a.estimate) specific.push("What will the repair cost?");
  if (firstCode) specific.push(`How would a mechanic confirm the cause of ${firstCode}?`);
  if (specific.length === 0) specific.push(CLEAN_CAR_QUESTION);

  return [...specific.slice(0, MAX_SUGGESTIONS - ALWAYS.length), ...ALWAYS];
}

// Drops questions already asked in this conversation (case and spacing ignored).
export function notYetAsked(suggestions: string[], asked: string[]): string[] {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const seen = new Set(asked.map(norm));
  return suggestions.filter((s) => !seen.has(norm(s)));
}
