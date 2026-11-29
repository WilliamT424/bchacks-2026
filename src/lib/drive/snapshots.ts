// Idle against rolling (issue #169): one reading with the car stopped and one later reading with it moving, from
// the same drive. It shows what changed and never says what the change means. Pure TypeScript.

import { tempText } from "../rules/format";
import type { Units } from "../rules/types";
import type { DriveRecording, DriveSample } from "./types";

/** Above this the engine is running, not cranking or off. Same bar as the idle rule. */
const RUNNING_RPM = 400;
/** Below this the car is only creeping. */
const ROLLING_KPH = 20;

type Field = "coolantC" | "moduleV" | "stftPct" | "ltftPct";

const FIELDS: ReadonlyArray<{ field: Field; label: string }> = [
  { field: "coolantC", label: "Coolant temperature" },
  { field: "moduleV", label: "Charging voltage" },
  { field: "stftPct", label: "Short-term fuel trim" },
  { field: "ltftPct", label: "Long-term fuel trim" },
];

export interface SnapshotRow {
  label: string;
  idle: string;
  rolling: string;
  /** "Up 0.2 V", "Down 3 °C" or "No change", worked out from the two values as shown. */
  change: string;
}

export interface SnapshotComparison {
  /** The first reading with the car stopped and the engine running. */
  idle: DriveSample | null;
  /** The fastest reading after the idle one. */
  rolling: DriveSample | null;
  rows: SnapshotRow[];
  /** Values left out because one snapshot or both lack them, each with the reason. */
  omitted: Array<{ label: string; reason: string }>;
}

function display(field: Field, units: Units): { shown: (v: number) => number; text: (n: number) => string; step: (n: number) => string } {
  if (field === "coolantC") {
    const degrees = units === "imperial" ? "°F" : "°C";
    return {
      // The number tempText prints, so the change always matches the two values.
      shown: (v) => parseInt(tempText(v, units).replace(/,/g, ""), 10),
      text: (n) => `${n} ${degrees}`,
      step: (n) => `${n} ${degrees}`,
    };
  }
  const shown = (v: number) => Math.round(v * 10) / 10;
  if (field === "moduleV") return { shown, text: (n) => `${n.toFixed(1)} V`, step: (n) => `${n.toFixed(1)} V` };
  // A difference between two percentages is in points, not percent.
  return { shown, text: (n) => `${n.toFixed(1)}%`, step: (n) => `${n.toFixed(1)} points` };
}

export function compareSnapshots(recording: DriveRecording, units: Units = "metric"): SnapshotComparison {
  const { samples } = recording;
  const idle = samples.find((s) => s.speedKph === 0 && (s.rpm ?? 0) > RUNNING_RPM) ?? null;

  let rolling: DriveSample | null = null;
  for (const s of idle ? samples : []) {
    if (s.t > idle!.t && (s.speedKph ?? 0) >= ROLLING_KPH && s.speedKph! > (rolling?.speedKph ?? 0)) rolling = s;
  }

  const rows: SnapshotRow[] = [];
  const omitted: SnapshotComparison["omitted"] = [];
  if (!idle || !rolling) return { idle, rolling, rows, omitted };

  for (const { field, label } of FIELDS) {
    const a = idle[field];
    const b = rolling[field];
    if (a === undefined || b === undefined) {
      const reason =
        a !== undefined ? "Not read while rolling." : b !== undefined ? "Not read at idle." : "Not read at idle or while rolling.";
      omitted.push({ label, reason });
      continue;
    }
    const { shown, text, step } = display(field, units);
    const from = shown(a);
    const to = shown(b);
    const delta = Math.round((to - from) * 10) / 10;
    rows.push({
      label,
      idle: text(from),
      rolling: text(to),
      change: delta === 0 ? "No change" : `${delta > 0 ? "Up" : "Down"} ${step(Math.abs(delta))}`,
    });
  }
  return { idle, rolling, rows, omitted };
}
