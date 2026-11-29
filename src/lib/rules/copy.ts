// Copy deck for red flags, trade-in confidence and scan headlines (PLAN.md §11, §16.7). Every sentence
// the rules engine produces is here, so tone can be reviewed in one place.
//
// Tone rules (PLAN.md §5): a code is a symptom, not a diagnosis, and wording about cleared codes never
// accuses anyone. A battery disconnect resets the same counters as clearing codes, so the copy always
// names both. tests/unit/rules/copy.test.ts checks this file and the fixtures for BANNED_WORDS.
import { distanceEvidence, distanceShort, distanceText, formatInt, joinList, minutesText, odometerText, plural, countWord, voltsText } from "./format";
import { plainForCode, plainTitles } from "./plain";
import type { Units } from "./types";

// §16.7: never in customer copy (and, to be safe, nowhere in rule copy or fixtures).
export const BANNED_WORDS = ["tampered", "fraud", "hiding", "lied", "scam"] as const;

export const COPY = {
  codesUnread: "Some checks couldn't be read, so the warning light or trouble codes may be missing. Ask for a second scan.",
  cleanCar: "Good news: no fault codes, and every self-test has finished. This car's computer has nothing to hide.",
  aiUnavailable: "Smart diagnosis is offline right now. Showing standard code descriptions instead.",
  partsNoneFound: "We couldn't find a verified listing for this part. Use the search link, or ask the parts counter with the VIN.",
  unsupportedData: (thing: string) => `This car doesn't report ${thing}. That's normal for some models.`,
  engineOff: "Engine off: live data and charging checks skipped.",
  resetCauses: "This happens when codes are cleared or the battery is disconnected.",
  storedCodesCustomer: (codes: string[]) =>
    `The car's computer has stored ${plural(codes.length, "a trouble code", "trouble codes")} (${plainTitles(codes)}). A code is a symptom, so a technician should confirm the cause.`,
} as const;

const codeList = (codes: string[]) => codes.join(", ");

type ResetFacts = { distanceKm: number | null; warmups: number | null; minutes: number | null };

function resetFactsText(f: ResetFacts, units: Units): string {
  const parts: string[] = [];
  if (f.distanceKm !== null) parts.push(distanceText(f.distanceKm, units));
  if (f.warmups !== null) parts.push(`${formatInt(f.warmups)} ${plural(f.warmups, "warm-up", "warm-ups")}`);
  if (f.minutes !== null) parts.push(`${minutesText(f.minutes)} of engine run time`);
  return joinList(parts);
}

export const FLAG_COPY = {
  permanentOnly: {
    title: (codes: string[]) => `Hidden fault: ${codeList(codes)} still in memory`,
    dealer: (codes: string[]) =>
      `${codeList(codes)} ${plural(codes.length, "is", "are")} in permanent memory with no stored codes. Permanent codes can't be erased with a scan tool and clear only after the car re-tests itself and passes, so the fault was likely not repaired.`,
    customer: (codes: string[]) =>
      `The warning light is off, but the car's computer still remembers a problem (${plainTitles(codes)}). This memory can't be erased with a scan tool. It clears only after the car re-tests itself and passes.`,
  },
  clearedRecent: {
    title: (f: ResetFacts, units: Units) => {
      if (f.distanceKm !== null) return `Codes cleared ${distanceText(f.distanceKm, units)} ago`;
      if (f.warmups !== null) return `Codes cleared ${formatInt(f.warmups)} ${plural(f.warmups, "warm-up", "warm-ups")} ago`;
      return "Codes cleared recently";
    },
    dealer: (f: ResetFacts, units: Units) =>
      `The fault memory was reset recently: ${resetFactsText(f, units)} since the reset. ${COPY.resetCauses} The self-tests start over afterwards, so a fault may not show yet. Re-scan after a mixed drive before relying on a clean result.`,
    customer: (selfTestsUnfinished: boolean) =>
      selfTestsUnfinished
        ? "The car's fault memory was reset recently, either by clearing codes or by disconnecting the battery. Some self-checks haven't finished yet, so we can't confirm everything is OK."
        : "The car's fault memory was reset recently, either by clearing codes or by disconnecting the battery. Its self-checks have finished since then, but there is less driving history than usual to go on.",
  },
  monitorsIncomplete: {
    title: (n: number) => `${n} ${plural(n, "self-test", "self-tests")} not finished`,
    dealer: (labels: string[], supported: number) => {
      const n = labels.length;
      return `${n} of ${supported} supported self-tests ${plural(n, "hasn't", "haven't")} finished: ${joinList(labels)}. Faults in ${plural(n, "that system", "those systems")} can't be ruled out until ${plural(n, "it completes", "they complete")}, usually after a mixed drive.`;
    },
    customer: (phrases: string[]) =>
      `Your car runs self-tests while you drive. ${phrases.length} of them ${plural(phrases.length, "hasn't", "haven't")} finished yet: ${joinList(phrases)}.`,
  },
  milOn: {
    title: () => "Check-engine light is ON",
    dealer: (stored: string[]) =>
      stored.length
        ? `The check-engine light is on with ${stored.length} stored ${plural(stored.length, "code", "codes")}: ${codeList(stored)}. The car has confirmed a fault.`
        : "The check-engine light is on. The car has confirmed a fault.",
    customer: () => "The check-engine light is on, which means the car has confirmed a fault.",
  },
  milDistance: {
    title: (km: number, units: Units) => `Driven ${distanceText(km, units)} with the light on`,
    dealer: (km: number, minutes: number | null, units: Units) =>
      `The car has been driven ${distanceText(km, units)} with the check-engine light on${minutes ? ` (${minutesText(minutes)} of engine run time)` : ""}.`,
    customer: (km: number, units: Units) => `The car has been driven ${distanceText(km, units)} with the warning light on.`,
  },
  pending: {
    title: (codes: string[]) => `Developing issue: ${codeList(codes)}`,
    dealer: (codes: string[]) =>
      `Pending ${plural(codes.length, "code", "codes")} ${codeList(codes)}: the car has seen a possible fault once and is waiting for another drive to confirm it.`,
    customer: (codes: string[]) => `The car has noticed something it's still double-checking (${plainTitles(codes)}).`,
  },
  odoMismatch: {
    title: () => "Odometer mismatch",
    dealer: (pidKm: number, userKm: number, units: Units) =>
      `The engine computer reports ${odometerText(pidKm, units)}; the dashboard reading entered was ${odometerText(userKm, units)} (a difference of ${distanceEvidence(Math.abs(pidKm - userKm), units)}). Check the entered reading and the service records: a replaced instrument cluster or engine computer can also explain a difference.`,
    customer: (pidKm: number, userKm: number, units: Units) =>
      `The mileage stored in the engine computer (${odometerText(pidKm, units)}) doesn't match the dashboard reading (${odometerText(userKm, units)}).`,
  },
  battery: {
    title: (kind: BatteryKind) => BATTERY_TITLES[kind],
    dealer: (kind: BatteryKind, v: number) =>
      kind === "low"
        ? `The battery reads ${voltsText(v)} with the engine off (12.2 V or more is normal). Test the battery.`
        : `System voltage is ${voltsText(v)} with the engine running (13.0 to 15.0 V is normal). Check the alternator, battery and connections.`,
    customer: (v: number) => `The battery/charging system reading was ${voltsText(v)}, outside the normal range.`,
  },
  network: {
    title: () => "Network communication fault",
    dealer: (codes: string[]) =>
      `Network ${plural(codes.length, "code", "codes")} ${codeList(codes)}: some of the car's modules aren't communicating. Often wiring, a connector or a weak battery; check those before quoting a module.`,
    customer: () => "Some of the car's computers aren't talking to each other properly. Often wiring.",
  },
  recalls: {
    title: (n: number) => `${n} ${plural(n, "recall", "recalls")} for this model`,
    dealer: (n: number) =>
      `${n} ${plural(n, "recall is", "recalls are")} listed for this model and year, not this exact car. Check the VIN on the official lookup to see whether ${plural(n, "it was", "they were")} done.`,
    customer: (n: number) =>
      n === 1
        ? "There is 1 safety recall for this model and year. It may already have been fixed. Check with the manufacturer using the VIN."
        : `There are ${n} safety recalls for this model and year. They may already have been fixed. Check with the manufacturer using the VIN.`,
  },
  codesUnread: {
    title: () => "Some checks couldn't be read",
    dealer: () => "The warning light or trouble codes weren't fully read. Scan the car again before relying on this result.",
    customer: () => COPY.codesUnread,
  },
  scanIncomplete: {
    title: () => "Scan incomplete",
    dealer: (problems: string[]) =>
      ["The scan didn't finish, so some checks may be missing.", ...problems, "Reconnect and resume to fill the gaps."].join(" "),
    customer: () => "We couldn't finish every check.",
  },
} as const;

export type BatteryKind = "low" | "notCharging" | "overCharging";
const BATTERY_TITLES: Record<BatteryKind, string> = { low: "Battery low", notCharging: "Not charging properly", overCharging: "Over-charging" };

// Trade-in confidence "why" lines (§11) that aren't a red flag title.
export const CONFIDENCE_COPY = {
  noCodes: "No trouble codes in the car's memory",
  allSelfTestsDone: "Every self-test has finished",
  storedCodes: (codes: string[]) => `${codes.length} stored trouble ${plural(codes.length, "code", "codes")}: ${codeList(codes)}`,
  scanIncomplete: "Scan incomplete, so some checks are missing",
  codesUnread: "Some checks couldn't be read",
} as const;

// §16.7 "Cleared + permanent", dealer: "Codes cleared 9 mi ago. P0420 still in permanent memory, so the fault was likely not repaired."
export function clearedPermanentDealer(f: ResetFacts, codes: string[], units: Units): string {
  const when =
    f.distanceKm !== null
      ? `Codes cleared ${distanceShort(f.distanceKm, units)} ago.`
      : f.warmups !== null
        ? `Codes cleared ${formatInt(f.warmups)} ${plural(f.warmups, "warm-up", "warm-ups")} ago.`
        : "Codes cleared recently.";
  return `${when} ${codeList(codes)} still in permanent memory, so the fault was likely not repaired.`;
}

// §16.7 "Cleared + permanent", customer.
export function clearedPermanentCustomer(codes: string[]): string {
  const areas = [...new Set(codes.map((c) => plainForCode(c).area))];
  const problems =
    areas.length === 1 && codes.length === 1
      ? `one problem with ${areas[0]}`
      : `${countWord(codes.length)} problems, with ${joinList(areas)}`;
  return `The car's fault memory was reset recently, which happens when codes are cleared or the battery is disconnected. The computer still remembers ${problems}. It will only forget ${plural(codes.length, "it", "them")} once the car re-tests itself and passes.`;
}
