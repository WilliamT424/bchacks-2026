// Live alerts shown while a test drive records. Each one states the reading and the limit it crossed; none is a
// diagnosis. The limits are general guidance, the same ones the after-drive rules use, not this car's
// specification. Pure TypeScript.
import { tempText, voltsText } from "../rules/format";
import type { Units } from "../rules/types";
import { CHARGING_MAX_V, CHARGING_MIN_V, ENGINE_RUNNING_RPM } from "./rules/charging";
import { OVERHEAT_C } from "./rules/overheat";
import { WARM_C, WARMUP_MS } from "./rules/warmup";
import type { DriveSample } from "./types";

/** A condition must hold for this many readings in a row, so one odd reading doesn't flash an alert. */
export const ALERT_SAMPLES = 3;

/** With no new reading for this long, drop the readings: they no longer describe the car now. */
export const STALE_AFTER_MS = 5000;

export interface LiveAlert {
  id: "LIVE-VOLTAGE-LOW" | "LIVE-VOLTAGE-HIGH" | "LIVE-HOT" | "LIVE-COLD";
  severity: "high" | "medium";
  title: string;
  /** What was read and why it was flagged. */
  detail: string;
}

export interface LiveCheck {
  alerts: LiveAlert[];
  /** What couldn't be checked from the newest reading, in plain words. */
  unchecked: Array<"voltage" | "coolant temperature">;
}

/** `recent` is the newest readings, oldest first. Pass none when they are stale. */
export function liveCheck(recent: DriveSample[], units: Units = "metric"): LiveCheck {
  const latest = recent.at(-1);
  const last = recent.slice(-ALERT_SAMPLES);
  const holds = (condition: (s: DriveSample) => boolean) => last.length === ALERT_SAMPLES && last.every(condition);
  const running = (s: DriveSample) => s.rpm !== undefined && s.rpm > ENGINE_RUNNING_RPM;
  const alerts: LiveAlert[] = [];
  const unchecked: LiveCheck["unchecked"] = [];

  // With the engine off the voltage is only the battery's, so charging can't be judged.
  if (latest?.moduleV === undefined || !running(latest)) unchecked.push("voltage");
  else if (holds((s) => running(s) && s.moduleV !== undefined && s.moduleV < CHARGING_MIN_V)) {
    alerts.push({
      id: "LIVE-VOLTAGE-LOW",
      severity: "medium",
      title: "Voltage low",
      detail: `Reading ${voltsText(latest.moduleV)}. Flagged below ${voltsText(CHARGING_MIN_V)} with the engine running.`,
    });
  } else if (holds((s) => running(s) && s.moduleV !== undefined && s.moduleV > CHARGING_MAX_V)) {
    alerts.push({
      id: "LIVE-VOLTAGE-HIGH",
      severity: "medium",
      title: "Voltage high",
      detail: `Reading ${voltsText(latest.moduleV)}. Flagged above ${voltsText(CHARGING_MAX_V)} with the engine running.`,
    });
  }

  if (latest?.coolantC === undefined) unchecked.push("coolant temperature");
  else if (holds((s) => s.coolantC !== undefined && s.coolantC >= OVERHEAT_C)) {
    alerts.unshift({
      id: "LIVE-HOT",
      severity: "high",
      title: "Engine running hot",
      detail: `Coolant reads ${tempText(latest.coolantC, units)}. Flagged at ${tempText(OVERHEAT_C, units)} or more.`,
    });
  } else if (holds((s) => s.t >= WARMUP_MS && s.coolantC !== undefined && s.coolantC < WARM_C)) {
    const minutes = WARMUP_MS / 60_000;
    alerts.push({
      id: "LIVE-COLD",
      severity: "medium",
      title: "Engine not up to temperature",
      detail: `Coolant reads ${tempText(latest.coolantC, units)}. Flagged below ${tempText(WARM_C, units)} after ${minutes} minutes of recording.`,
    });
  }

  return { alerts, unchecked };
}
