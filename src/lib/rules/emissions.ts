// Emissions-test readiness (issue #120): would this car pass the OBD part of an emissions test today?
// The same check as RepairSolutions2's readiness light, from data every scan already has. Pure and isomorphic.
//
// The limits are the ones in EPA's OBD inspection guidance (EPA420-R-01-015, 2001), which most US programs use:
// a 1996–2000 car may have up to two unfinished self-tests, a 2001 or newer car one. Continuous self-tests
// (misfire, fuel system, components) run all the time and don't count. A check-engine light that is on fails.
// Rules vary by province and state, so screens show EMISSIONS_NOTE with the verdict.
import type { ScanResult } from "../scan/types";

export type EmissionsVerdict = "ready" | "not_ready" | "fail" | "unknown";

export type EmissionsReadiness = {
  verdict: EmissionsVerdict;
  /** Plain one-line verdict, e.g. "Not ready for an emissions test yet". */
  title: string;
  /** Why, in one or two sentences. Neutral: it describes the car, not the seller. */
  detail: string;
  /** Unfinished self-tests that count (non-continuous ones). */
  unfinished: number;
  /** Self-tests that count and the car supports. */
  checked: number;
  /** How many unfinished self-tests the model year allows. */
  allowed: number;
  /** True when the model year was unknown and the stricter 2001+ limit was used. */
  yearAssumed: boolean;
};

export const EMISSIONS_NOTE =
  "Based on the OBD check most US emissions programs use (EPA guidance). Rules vary by province and state, and this isn't an official test.";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function emissionsReadiness(scan: Pick<ScanResult, "monitors" | "mil">, modelYear: number | null): EmissionsReadiness {
  const yearAssumed = modelYear === null;
  const allowed = modelYear !== null && modelYear <= 2000 ? 2 : 1;
  const counted = Object.values(scan.monitors).filter((m) => m && m.state !== "unsupported" && !m.continuous);
  const unfinished = counted.filter((m) => m?.state === "incomplete").length;
  const base = { unfinished, checked: counted.length, allowed, yearAssumed };
  const yearNote = yearAssumed ? " (the limit for 2001 and newer cars, as the model year isn't known)" : ` for a ${modelYear} car`;

  if (scan.mil.on) {
    return {
      ...base,
      verdict: "fail",
      title: "Would fail an emissions test",
      detail: "The check-engine light is on. An emissions test fails while it is on, whatever the self-tests show.",
    };
  }
  if (counted.length === 0) {
    return {
      ...base,
      verdict: "unknown",
      title: "Emissions readiness unknown",
      detail: "This car didn't report the self-tests an emissions test checks.",
    };
  }
  if (unfinished > allowed) {
    return {
      ...base,
      verdict: "not_ready",
      title: "Not ready for an emissions test yet",
      detail: `${plural(unfinished, "self-test hasn't", "self-tests haven't")} finished. Up to ${allowed} may be unfinished${yearNote}. Self-tests restart when codes are cleared or the battery is disconnected; a few days of normal driving usually finishes them.`,
    };
  }
  return {
    ...base,
    verdict: "ready",
    title: "Ready for an emissions test",
    detail:
      unfinished === 0
        ? `The check-engine light is off and all ${counted.length} self-tests an emissions test checks are finished.`
        : `The check-engine light is off and ${counted.length - unfinished} of ${counted.length} self-tests are finished. Up to ${allowed} may be unfinished${yearNote}.`,
  };
}
