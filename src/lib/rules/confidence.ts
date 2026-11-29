// Trade-in Confidence (PLAN.md §11): Low if any high flag; Medium if any medium flag or any stored code;
// High otherwise. Always shown with the "why": the top 2 reasons. Pure and isomorphic.
//
// It takes only flag ids, severities and titles plus the stored codes, so the verify page can compute
// it from a signed report payload as well as from a fresh scan.
import type { ScanResult } from "../scan/types";
import { CONFIDENCE_COPY } from "./copy";
import { SEVERITY_RANK, type RedFlag } from "./types";
import { codesUnread, flaggedCodesUnread } from "./unread";

export type ConfidenceLevel = "high" | "medium" | "low";
export type TradeInConfidence = { level: ConfidenceLevel; label: "High" | "Medium" | "Low"; why: string[] };

type FlagLike = Pick<RedFlag, "id" | "severity" | "title">;

const LABELS = { high: "High", medium: "Medium", low: "Low" } as const;

export function tradeInConfidence(flags: readonly FlagLike[], facts: { storedCodes: readonly string[]; scanComplete: boolean; codesUnread?: boolean }): TradeInConfidence {
  const sorted = [...flags].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  const titles = (severity: FlagLike["severity"]) => sorted.filter((f) => f.severity === severity).map((f) => f.title);
  const stored = [...new Set(facts.storedCodes)];

  let level: ConfidenceLevel = "high";
  if (stored.length > 0 || titles("medium").length > 0) level = "medium";
  if (titles("high").length > 0) level = "low";
  // An unfinished scan, or one whose codes weren't all read, never reads as High (DECISIONS.md).
  const unread = facts.codesUnread || flaggedCodesUnread(flags);
  const capped = level === "high" && (!facts.scanComplete || unread);
  if (capped) level = "medium";

  let why: string[];
  if (level === "high") {
    const unfinished = sorted.find((f) => f.id === "RF-MONITORS-INCOMPLETE");
    why = [CONFIDENCE_COPY.noCodes, unfinished ? unfinished.title : CONFIDENCE_COPY.allSelfTestsDone];
  } else {
    why = [
      ...titles("high"),
      ...titles("medium"),
      ...(stored.length > 0 ? [CONFIDENCE_COPY.storedCodes(stored)] : []),
      ...(capped && !facts.scanComplete ? [CONFIDENCE_COPY.scanIncomplete] : []),
      ...(capped && unread ? [CONFIDENCE_COPY.codesUnread] : []),
      ...titles("info").filter((t) => !(capped && (t === "Scan incomplete" || t === CONFIDENCE_COPY.codesUnread))),
    ];
  }
  return { level, label: LABELS[level], why: why.slice(0, 2) };
}

export function confidenceForScan(scan: ScanResult, flags: readonly FlagLike[]): TradeInConfidence {
  return tradeInConfidence(flags, {
    storedCodes: scan.dtcs.filter((d) => d.kind === "stored").map((d) => d.code),
    scanComplete: scan.complete,
    codesUnread: codesUnread(scan),
  });
}
