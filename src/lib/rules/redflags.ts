// Red-flag rules engine (PLAN.md §11). Pure and isomorphic: the browser runs it for instant UI right
// after a scan; the server runs it again on PUT scan and its answer is the one that is stored and signed.
import type { Recall } from "../enrich/types";
import { MONITOR_NAMES, type ScanResult } from "../scan/types";
import { clearedPermanentCustomer, clearedPermanentDealer, COPY, CONFIDENCE_COPY, FLAG_COPY, type BatteryKind } from "./copy";
import { distanceEvidence, formatInt, minutesText, odometerText, voltsText } from "./format";
import { MONITOR_PLAIN } from "./plain";
import { DEFAULT_RULES_CONFIG, SEVERITY_RANK, type Evidence, type RedFlag, type RedFlagId, type RulesConfig, type Severity } from "./types";
import { codesUnread } from "./unread";

// Fixed thresholds from §11. CLEARED_KM_THRESHOLD is configurable (RulesConfig.clearedKmThreshold).
export const THRESHOLDS = {
  clearedWarmups: 10, // fewer warm-ups than this since the reset is recent
  clearedMinutes: 300, // less engine run time than this since the reset is recent
  odometerMinKm: 500, // an odometer difference must exceed max(500 km, 2 % of the user's reading)
  odometerPct: 0.02,
  batteryOffMinV: 12.2, // engine off: below this is "Battery low"
  chargingMinV: 13.0, // engine running: below this is "Not charging properly"
  chargingMaxV: 15.0, // engine running: above this is "Over-charging"
} as const;

export type EvaluateContext = Partial<RulesConfig> & {
  // Recalls for the decoded make/model/year. Omit (or null) when the vehicle is unknown.
  recalls?: readonly Recall[] | null;
};

const uniq = (codes: string[]) => [...new Set(codes)];

function codesOf(scan: ScanResult, kind: "stored" | "pending" | "permanent"): string[] {
  return uniq(scan.dtcs.filter((d) => d.kind === kind).map((d) => d.code));
}

function flag(id: RedFlagId, severity: Severity, title: string, dealerText: string, customerText: string, evidence: Evidence[]): RedFlag {
  return { id, severity, title, dealerText, customerText, evidence };
}

// Supported, non-continuous self-tests that haven't finished, in §8.8 order.
export function incompleteMonitors(scan: ScanResult): { incomplete: (typeof MONITOR_NAMES)[number][]; supported: number } {
  const supported = MONITOR_NAMES.filter((name) => {
    const m = scan.monitors[name];
    return m && m.state !== "unsupported" && !m.continuous;
  });
  return { incomplete: supported.filter((name) => scan.monitors[name]?.state === "incomplete"), supported: supported.length };
}

// The voltage the battery rule reads: the car's own module voltage (PID 42), else the adapter's ATRV.
export function batteryVoltage(scan: ScanResult): number | null {
  return scan.live.moduleV ?? scan.adapter.voltage ?? null;
}

export function evaluate(scan: ScanResult, ctx: EvaluateContext = {}): RedFlag[] {
  const units = ctx.units ?? DEFAULT_RULES_CONFIG.units;
  const clearedKm = ctx.clearedKmThreshold ?? DEFAULT_RULES_CONFIG.clearedKmThreshold;
  const flags: RedFlag[] = [];

  const stored = codesOf(scan, "stored");
  const pending = codesOf(scan, "pending");
  const permanent = codesOf(scan, "permanent");
  const monitors = incompleteMonitors(scan);

  // RF-PERMANENT-ONLY: permanent code(s) and nothing stored. An error in the "mil" step may mean the stored codes
  // were never read, and an unread list must not count as an empty one.
  const codesReadCleanly = !scan.errors.some((e) => e.step === "mil");
  const permanentOnly = codesReadCleanly && permanent.length > 0 && stored.length === 0;
  if (permanentOnly) {
    flags.push(
      flag(
        "RF-PERMANENT-ONLY",
        "high",
        FLAG_COPY.permanentOnly.title(permanent),
        FLAG_COPY.permanentOnly.dealer(permanent),
        FLAG_COPY.permanentOnly.customer(permanent),
        permanent.map((code) => ({ label: "Permanent code", value: code })),
      ),
    );
  }

  // RF-CLEARED-RECENT: any of distance < threshold, warm-ups < 10, run time < 300 min.
  const reset = { distanceKm: scan.sinceCleared.distanceKm, warmups: scan.sinceCleared.warmups, minutes: scan.sinceCleared.minutes };
  const hits = [
    reset.distanceKm !== null && reset.distanceKm < clearedKm,
    reset.warmups !== null && reset.warmups < THRESHOLDS.clearedWarmups,
    reset.minutes !== null && reset.minutes < THRESHOLDS.clearedMinutes,
  ].filter(Boolean).length;
  if (hits > 0) {
    const evidence: Evidence[] = [];
    if (reset.distanceKm !== null) evidence.push({ label: "Distance since codes cleared", value: distanceEvidence(reset.distanceKm, units) });
    if (reset.warmups !== null) evidence.push({ label: "Warm-ups since cleared", value: formatInt(reset.warmups) });
    if (reset.minutes !== null) evidence.push({ label: "Engine run time since cleared", value: minutesText(reset.minutes) });
    flags.push(
      flag(
        "RF-CLEARED-RECENT",
        permanentOnly || hits >= 2 ? "high" : "medium",
        FLAG_COPY.clearedRecent.title(reset, units),
        FLAG_COPY.clearedRecent.dealer(reset, units),
        FLAG_COPY.clearedRecent.customer(monitors.incomplete.length > 0),
        evidence,
      ),
    );
  }

  // RF-MONITORS-INCOMPLETE: ≥2 unfinished → medium, exactly 1 → info.
  const n = monitors.incomplete.length;
  if (n > 0) {
    flags.push(
      flag(
        "RF-MONITORS-INCOMPLETE",
        n >= 2 ? "medium" : "info",
        FLAG_COPY.monitorsIncomplete.title(n),
        FLAG_COPY.monitorsIncomplete.dealer(monitors.incomplete.map((m) => MONITOR_PLAIN[m].label), monitors.supported),
        FLAG_COPY.monitorsIncomplete.customer(monitors.incomplete.map((m) => MONITOR_PLAIN[m].phrase)),
        monitors.incomplete.map((m) => ({ label: MONITOR_PLAIN[m].label, value: "Not finished" })),
      ),
    );
  }

  // RF-MIL-ON
  if (scan.mil.on) {
    flags.push(
      flag("RF-MIL-ON", "high", FLAG_COPY.milOn.title(), FLAG_COPY.milOn.dealer(stored), FLAG_COPY.milOn.customer(), [
        { label: "Check-engine light", value: "On" },
        ...(stored.length ? [{ label: "Stored codes", value: stored.join(", ") }] : []),
      ]),
    );
  }

  // RF-MIL-DISTANCE: driven with the light on (> 0 km).
  const milKm = scan.withMil.distanceKm;
  if (milKm !== null && milKm > 0) {
    flags.push(
      flag(
        "RF-MIL-DISTANCE",
        "medium",
        FLAG_COPY.milDistance.title(milKm, units),
        FLAG_COPY.milDistance.dealer(milKm, scan.withMil.minutes, units),
        FLAG_COPY.milDistance.customer(milKm, units),
        [
          { label: "Distance with the light on", value: distanceEvidence(milKm, units) },
          ...(scan.withMil.minutes ? [{ label: "Engine run time with the light on", value: minutesText(scan.withMil.minutes) }] : []),
        ],
      ),
    );
  }

  // RF-PENDING
  if (pending.length > 0) {
    flags.push(
      flag(
        "RF-PENDING",
        "medium",
        FLAG_COPY.pending.title(pending),
        FLAG_COPY.pending.dealer(pending),
        FLAG_COPY.pending.customer(pending),
        pending.map((code) => ({ label: "Pending code", value: code })),
      ),
    );
  }

  // RF-ODO-MISMATCH: |pid − user| > max(500 km, 2 % of user).
  const pidKm = scan.odometer.pidKm;
  const userKm = scan.odometer.userKm;
  if (pidKm !== null && Math.abs(pidKm - userKm) > Math.max(THRESHOLDS.odometerMinKm, THRESHOLDS.odometerPct * userKm)) {
    flags.push(
      flag("RF-ODO-MISMATCH", "high", FLAG_COPY.odoMismatch.title(), FLAG_COPY.odoMismatch.dealer(pidKm, userKm, units), FLAG_COPY.odoMismatch.customer(pidKm, userKm, units), [
        { label: "Engine computer odometer", value: odometerText(pidKm, units) },
        { label: "Dashboard reading entered", value: odometerText(userKm, units) },
        { label: "Difference", value: distanceEvidence(Math.abs(pidKm - userKm), units) },
      ]),
    );
  }

  // RF-BATTERY: off < 12.2 V; running < 13.0 V or > 15.0 V. Skipped when we don't know if it's running.
  const v = batteryVoltage(scan);
  let battery: BatteryKind | null = null;
  if (v !== null && scan.engineRunning === false && v < THRESHOLDS.batteryOffMinV) battery = "low";
  if (v !== null && scan.engineRunning === true && v < THRESHOLDS.chargingMinV) battery = "notCharging";
  if (v !== null && scan.engineRunning === true && v > THRESHOLDS.chargingMaxV) battery = "overCharging";
  if (battery && v !== null) {
    flags.push(
      flag("RF-BATTERY", "medium", FLAG_COPY.battery.title(battery), FLAG_COPY.battery.dealer(battery, v), FLAG_COPY.battery.customer(v), [
        { label: "Voltage", value: voltsText(v) },
        { label: "Engine", value: scan.engineRunning ? "Running" : "Off" },
      ]),
    );
  }

  // RF-NETWORK: any U-code, whatever its kind.
  const network = uniq(scan.dtcs.filter((d) => d.code.startsWith("U")).map((d) => d.code));
  if (network.length > 0) {
    flags.push(
      flag(
        "RF-NETWORK",
        "medium",
        FLAG_COPY.network.title(),
        FLAG_COPY.network.dealer(network),
        FLAG_COPY.network.customer(),
        network.map((code) => ({ label: "Network code", value: code })),
      ),
    );
  }

  // RF-CODES-UNREAD
  if (codesUnread(scan)) {
    flags.push(
      flag("RF-CODES-UNREAD", "info", FLAG_COPY.codesUnread.title(), FLAG_COPY.codesUnread.dealer(), FLAG_COPY.codesUnread.customer(), [
        { label: "Warning light and trouble codes", value: "Not fully read" },
        ...scan.errors.filter((e) => e.step === "mil").map((e) => ({ label: "Problem (mil)", value: e.message })),
      ]),
    );
  }

  // RF-RECALLS
  const recalls = ctx.recalls?.length ?? 0;
  if (recalls > 0) {
    flags.push(
      flag("RF-RECALLS", "info", FLAG_COPY.recalls.title(recalls), FLAG_COPY.recalls.dealer(recalls), FLAG_COPY.recalls.customer(recalls), [
        { label: "Recalls for this model and year", value: String(recalls) },
      ]),
    );
  }

  // RF-SCAN-INCOMPLETE
  if (!scan.complete) {
    const problems = scan.errors.map((e) => e.message);
    flags.push(
      flag(
        "RF-SCAN-INCOMPLETE",
        "info",
        FLAG_COPY.scanIncomplete.title(),
        FLAG_COPY.scanIncomplete.dealer(problems),
        FLAG_COPY.scanIncomplete.customer(),
        [{ label: "Scan finished", value: "No" }, ...scan.errors.map((e) => ({ label: `Problem (${e.step})`, value: e.message }))],
      ),
    );
  }

  // high → medium → info; ties keep the §11 table order (Array.prototype.sort is stable).
  return flags.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}

export type Headline = { dealer: string; customer: string };

// The one-line story at the top of the findings screen and the customer report (§16.7).
export function scanHeadline(scan: ScanResult, flags: readonly RedFlag[], units: RulesConfig["units"] = DEFAULT_RULES_CONFIG.units): Headline {
  const has = (id: RedFlagId) => flags.some((f) => f.id === id);
  if (has("RF-PERMANENT-ONLY") && has("RF-CLEARED-RECENT")) {
    const permanent = codesOf(scan, "permanent");
    const reset = { distanceKm: scan.sinceCleared.distanceKm, warmups: scan.sinceCleared.warmups, minutes: scan.sinceCleared.minutes };
    return { dealer: clearedPermanentDealer(reset, permanent, units), customer: clearedPermanentCustomer(permanent) };
  }
  const serious = flags.some((f) => f.severity !== "info");
  if (!serious && scan.dtcs.length === 0 && incompleteMonitors(scan).incomplete.length === 0 && scan.complete && !codesUnread(scan)) {
    return { dealer: COPY.cleanCar, customer: COPY.cleanCar };
  }
  const top = [...flags].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])[0];
  const stored = codesOf(scan, "stored");
  // Checked on the scan itself, so flags stored before this rule existed can't give the clean-car line either.
  if (codesUnread(scan) && !serious && stored.length === 0) {
    return { dealer: FLAG_COPY.codesUnread.title(), customer: COPY.codesUnread };
  }
  if (stored.length > 0 && (!top || top.severity === "info")) {
    return {
      dealer: CONFIDENCE_COPY.storedCodes(stored),
      customer: COPY.storedCodesCustomer(stored),
    };
  }
  if (top) return { dealer: top.title, customer: top.customerText };
  return { dealer: COPY.cleanCar, customer: COPY.cleanCar };
}
