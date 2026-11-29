// The text a private seller pastes into a listing (issue #113). Built only from the signed report, so it holds no
// customer name. There are no options to leave facts out: a recent reset or a partial scan is always stated.
// Wording follows src/lib/rules/copy.ts: it reports what the scan read and never calls a car good or perfect.
import { APP_NAME } from "../brand";
import { flaggedCodesUnread } from "../rules/unread";
import type { SignedReportPayload } from "./payload";

export function listingSummary(report: SignedReportPayload, verifyUrl: string): string {
  const { dtcs, monitors, resetEvidence: reset, redFlags, mil, scanComplete, demo, scannedAt } = report;
  const flagged = (id: string) => redFlags.some((f) => f.id === id);
  const unread = flaggedCodesUnread(redFlags);

  const codes = [...new Set([...dtcs.stored, ...dtcs.pending, ...dtcs.permanent])].sort();
  const tests = Object.values(monitors).filter((state) => state !== "unsupported");
  const complete = tests.filter((state) => state === "complete").length;
  const resetRead = [reset.distanceSinceClearedKm, reset.warmupsSinceCleared, reset.minutesSinceCleared].some((v) => v !== null);
  // Warnings the sentence doesn't already cover, so it can't read cleaner than the report does.
  const said = ["RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE"];
  const others = redFlags.filter((f) => f.severity !== "info" && !said.includes(f.id)).length;

  const facts = [
    ...(scanComplete ? [] : ["scan incomplete"]),
    ...(unread ? ["some checks couldn't be read"] : []),
    codes.length ? `fault ${codes.length === 1 ? "code" : "codes"} ${codes.join(", ")}` : scanComplete && !unread ? "no fault codes" : "no fault codes read",
    ...(mil.on ? ["check-engine light on"] : []),
    tests.length ? `${complete} of ${tests.length} self-tests complete` : "self-tests not reported",
    flagged("RF-CLEARED-RECENT")
      ? "codes cleared or battery disconnected recently"
      : resetRead
        ? "no recent code or battery reset seen"
        : "reset history not reported",
    ...(others ? [`${others} ${others === 1 ? "warning" : "warnings"} to read in the report`] : []),
  ];
  const date = new Date(scannedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return [
    `${demo ? "DEMO DATA, not a real vehicle. " : ""}OBD scan, ${date} (${APP_NAME}): ${facts.join(", ")}.`,
    `Check it wasn't edited: ${verifyUrl}`,
  ].join("\n");
}
