// "What to ask the seller" on the verify page (issue #54): fixed questions built from a signed report's
// red flags and codes. No AI. Neutral wording: a reset or a code has innocent explanations too, so these
// ask, they never accuse (PLAN.md §5, §16.7). Pure, so the browser can build the list.
import type { SignedReportPayload } from "../report/payload";
import { plainForCode } from "./plain";
import type { RedFlagId } from "./types";

type Facts = Pick<SignedReportPayload, "redFlags" | "dtcs">;

// One question per red flag. Flags not listed here add no question.
const BY_FLAG: Partial<Record<RedFlagId, string>> = {
  "RF-CLEARED-RECENT":
    "The car's computer was reset recently. Was the battery disconnected or replaced, or were fault codes cleared? When, and why?",
  "RF-PERMANENT-ONLY": "A fault was recorded before the reset. What was looked at or repaired, and is there an invoice?",
  "RF-MONITORS-INCOMPLETE":
    "Some self-tests haven't finished yet. Can the car be driven normally for a few days and scanned again before you decide?",
  "RF-MIL-ON": "The check-engine light is on. How long has it been on, and has a shop looked at it?",
  "RF-PENDING": "A problem may be starting to show. Have you noticed rough running, or a warning light that came and went?",
  "RF-ODO-MISMATCH":
    "The car's own distance reading doesn't match the odometer that was entered. Are there service records that show the mileage?",
  "RF-BATTERY": "How old is the battery, and has the car had any trouble starting?",
  "RF-NETWORK": "Some of the car's computers did not answer. Has there been electrical work or body repair?",
  "RF-CODES-UNREAD": "The trouble codes weren't all read. Can the car be scanned again before you decide?",
  "RF-RECALLS": "Have the open recalls been done? Ask for the dealer's recall paperwork.",
  "RF-SCAN-INCOMPLETE": "The scan didn't finish. Can the car be scanned again before you decide?",
};

export const ALWAYS_ASK = "Are there service records for this car?";

export function sellerQuestions(report: Facts): string[] {
  const questions: string[] = [];
  for (const flag of report.redFlags) {
    const q = BY_FLAG[flag.id as RedFlagId];
    if (q && !questions.includes(q)) questions.push(q);
  }
  const codes = [...new Set([...report.dtcs.stored, ...report.dtcs.pending, ...report.dtcs.permanent])].sort();
  for (const code of codes) {
    questions.push(`Code ${code} (${plainForCode(code).title}): has a shop checked this, and is there a quote or invoice?`);
  }
  questions.push(ALWAYS_ASK);
  return questions;
}
