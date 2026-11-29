// The live handover check (issue #162): what both phones show, and when a screen may still call it live.
// Pure and isomorphic. The summary comes only from a signed report, which never holds a customer name.
import { MONITOR_PLAIN } from "../rules/plain";
import { MONITOR_NAMES } from "../scan/types";
import type { SignedReportPayload } from "./payload";

export type HandoverSummary = {
  vehicle: string | null;
  // Read from the car's computer. A typed VIN is not evidence, so it is never shown here.
  vin: string | null;
  scannedAt: string;
  demo: boolean;
  scanComplete: boolean;
  selfTests: { complete: number; total: number; notFinished: string[] };
};

export type HandoverAnswer =
  | { state: "live"; code: string; secondsLeft: number; reportId: string; summary: HandoverSummary }
  | { state: "ended" | "expired" | "not_found" };

export function handoverSummary(report: SignedReportPayload): HandoverSummary {
  const reported = MONITOR_NAMES.filter((name) => report.monitors[name] && report.monitors[name] !== "unsupported");
  const notFinished = reported.filter((name) => report.monitors[name] === "incomplete");
  const v = report.vehicle;
  return {
    vehicle: v ? `${v.year} ${v.make} ${v.model}` : null,
    vin: report.vinFromEcu,
    scannedAt: report.scannedAt,
    demo: report.demo,
    scanComplete: report.scanComplete,
    selfTests: {
      complete: reported.length - notFinished.length,
      total: reported.length,
      notFinished: notFinished.map((name) => MONITOR_PLAIN[name].label),
    },
  };
}

// How often a screen asks the server, and how old an answer may be before it stops counting as live.
export const POLL_MS = 3_000;
export const STALE_MS = 8_000;

export type HandoverScreen = "checking" | "live" | "unconfirmed" | "ended" | "expired" | "not_found";

/** `ageMs` is the time since the request that got `answer` was sent. */
export function handoverScreen(answer: HandoverAnswer | null, ageMs: number): HandoverScreen {
  if (!answer) return "checking";
  if (answer.state !== "live") return answer.state;
  if (ageMs >= answer.secondsLeft * 1000) return "expired";
  return ageMs > STALE_MS ? "unconfirmed" : "live";
}
