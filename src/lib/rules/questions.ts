// "What to ask the seller" checklist for a verified signed report (issue #54). Fixed text only, no AI,
// built from the report's own red flags, codes and reset evidence. Neutral wording: questions, not
// accusations (PLAN.md §5, §16.7). Pure and isomorphic, so the verify page can also build it.
import type { SignedReportPayload } from "../report/payload";
import { distanceText } from "./format";
import { plainForCode } from "./plain";

export type SellerQuestion = { id: string; text: string };

type Facts = Pick<SignedReportPayload, "redFlags" | "dtcs" | "resetEvidence" | "odometer" | "units" | "mil" | "scanComplete">;

const has = (facts: Facts, id: string) => facts.redFlags.some((f) => f.id === id);

export function sellerQuestions(facts: Facts): SellerQuestion[] {
  const out: SellerQuestion[] = [];
  const add = (id: string, text: string) => out.push({ id, text });
  const km = facts.resetEvidence.distanceSinceClearedKm;

  if (has(facts, "RF-CLEARED-RECENT")) {
    const when = km !== null ? ` about ${distanceText(km, facts.units)} ago` : " recently";
    add(
      "cleared-recent",
      `The car's fault memory was reset${when}. Was the battery disconnected or were codes cleared, and if so, what work was done at the time?`,
    );
  }

  // Every code the car still remembers, named in plain words, once.
  const codes = [...new Set([...facts.dtcs.stored, ...facts.dtcs.pending, ...facts.dtcs.permanent])];
  for (const code of codes) {
    const permanentOnly = facts.dtcs.permanent.includes(code) && !facts.dtcs.stored.includes(code);
    const name = plainForCode(code).title;
    add(
      `code-${code}`,
      permanentOnly
        ? `${code} (${name}) is still in permanent memory. Has it been repaired? Ask for the invoice and whether the car has been driven enough to re-test it.`
        : `${code} (${name}): has a shop looked at this, and is there a quote or invoice?`,
    );
  }

  if (facts.mil.on || has(facts, "RF-MIL-ON")) add("mil-on", "The check-engine light is on. How long has it been on, and has anyone checked why?");
  if (has(facts, "RF-MONITORS-INCOMPLETE")) {
    add("monitors", "Some of the car's self-tests haven't finished. Can you drive it more, or bring it back for a second scan after a few days of normal driving?");
  }
  if (has(facts, "RF-ODO-MISMATCH")) {
    add("odometer", "The engine computer's mileage and the dashboard reading differ. Has the instrument cluster or engine computer been replaced? Ask for service records with mileage.");
  }
  if (has(facts, "RF-RECALLS")) add("recalls", "There are open safety recalls for this model. Have they been done? A dealer can check by VIN.");
  if (has(facts, "RF-BATTERY")) add("battery", "The battery voltage was low during the scan. How old is the battery, and has the car had trouble starting?");
  if (has(facts, "RF-CODES-UNREAD")) add("codes-unread", "The trouble codes weren't all read. Ask for a second scan before deciding.");
  if (!facts.scanComplete || has(facts, "RF-SCAN-INCOMPLETE")) add("scan-incomplete", "Part of the scan didn't finish. Ask for a second scan before deciding.");

  // Always worth asking, and gives a clean car a short list too.
  add("records", "Can you share the service records and the date of the last oil change?");
  return out;
}
