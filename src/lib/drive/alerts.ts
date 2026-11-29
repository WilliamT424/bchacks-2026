// Live alerts shown while a test drive is recording (issue #166). They describe what the car reports right now,
// not what is wrong with it: the findings after the drive are in findings.ts.
//
// An alert needs its value in each of the latest `SUSTAINED` samples. A sample holds only what was read in that
// round, so a failed or unsupported reading can't raise or keep an alert. A caller that stops getting samples
// must stop showing the alerts (`ALERT_STALE_MS`). The limits are general guidance, the same as the drive
// rules use, not a car maker's specification. Pure TypeScript.

import { tempText } from "../rules/format";
import type { Units } from "../rules/types";
import type { DriveSample } from "./types";

/** How many readings in a row it takes, so one odd value doesn't raise an alert. */
export const SUSTAINED = 3;
/** Real time without a new sample after which the alerts are out of date. */
export const ALERT_STALE_MS = 10_000;
/** Drive time after which a warm engine is expected (same as the warm-up rule). */
export const WARMUP_MS = 10 * 60_000;

export interface LiveAlert {
  id: "LIVE-HOT" | "LIVE-COLD" | "LIVE-VOLTAGE-LOW" | "LIVE-VOLTAGE-HIGH";
  severity: "high" | "medium" | "info";
  title: string;
  /** The value the car reported. */
  observed: string;
  /** Why it is flagged. */
  basis: string;
}

export interface LiveAlerts {
  alerts: LiveAlert[];
  /** What couldn't be checked because the latest readings didn't include it. */
  unchecked: string[];
}

export function liveAlerts(samples: readonly DriveSample[], units: Units = "metric"): LiveAlerts {
  const alerts: LiveAlert[] = [];
  const unchecked: string[] = [];
  const recent = samples.slice(-SUSTAINED);
  const latest = recent[recent.length - 1];
  if (!latest || recent.length < SUSTAINED) return { alerts, unchecked };

  const coolant = recent.flatMap((s) => (s.coolantC === undefined ? [] : [s.coolantC]));
  if (coolant.length < SUSTAINED) {
    unchecked.push("coolant temperature");
  } else if (coolant.every((c) => c >= 110)) {
    alerts.push({
      id: "LIVE-HOT",
      severity: "high",
      title: "Coolant is very hot",
      observed: `Coolant now: ${tempText(latest.coolantC!, units)}.`,
      basis: `Flagged at ${tempText(110, units)} or more, where engine damage becomes a risk.`,
    });
  } else if (latest.t - samples[0].t >= WARMUP_MS && coolant.every((c) => c < 75)) {
    alerts.push({
      id: "LIVE-COLD",
      severity: "medium",
      title: "Engine still not warm",
      observed: `Coolant now: ${tempText(latest.coolantC!, units)}, ${Math.floor((latest.t - samples[0].t) / 60_000)} minutes into the drive.`,
      basis: `Flagged below ${tempText(75, units)} after 10 minutes. Very cold weather can also cause this.`,
    });
  }

  // Voltage only means something about charging while the engine runs, so both readings are needed.
  const power = recent.flatMap((s) => (s.moduleV === undefined || s.rpm === undefined ? [] : [{ v: s.moduleV, rpm: s.rpm }]));
  if (power.length < SUSTAINED) {
    unchecked.push("charging voltage");
  } else if (power.every((p) => p.rpm > 500)) {
    const observed = `Voltage now: ${latest.moduleV!.toFixed(1)} V with the engine running.`;
    if (power.every((p) => p.v > 15.0)) {
      alerts.push({
        id: "LIVE-VOLTAGE-HIGH",
        severity: "medium",
        title: "Voltage is high",
        observed,
        basis: "Flagged above 15.0 V. About 13.5–14.8 V is typical.",
      });
    } else if (power.every((p) => p.v < 12.8)) {
      alerts.push({
        id: "LIVE-VOLTAGE-LOW",
        severity: "medium",
        title: "Voltage is low",
        observed,
        basis: "Flagged below 12.8 V. About 13.5–14.8 V is typical, and some cars lower it on purpose for short periods.",
      });
    }
  }

  return { alerts, unchecked };
}
