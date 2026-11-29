import type { DriveFinding, DriveSample } from "../types";

/** Coolant temperature (°C) at or above which a reading counts as the engine running hot. */
const HOT_C = 120;
/** How many consecutive hot readings are needed before we flag the drive. */
const MIN_CONSECUTIVE = 5;

/**
 * Flag an engine that ran hot: the coolant temperature held at or above 120 °C for several readings in a row.
 * Wording follows PLAN.md §5: it describes what was measured and never accuses anyone; `likelyCause` says
 * "often", because a symptom isn't a diagnosis.
 */
export function detectRanHot(samples: DriveSample[]): DriveFinding | null {
  if (samples.length < MIN_CONSECUTIVE) return null;

  let runStart = -1;
  let runLength = 0;
  let bestStart = -1;
  let bestLength = 0;

  for (let i = 0; i < samples.length; i++) {
    const temp = samples[i].coolantC;
    if (typeof temp === "number" && temp >= HOT_C) {
      if (runLength === 0) runStart = i;
      runLength += 1;
      if (runLength > bestLength) {
        bestStart = runStart;
        bestLength = runLength;
      }
    } else {
      // A missing or cooler reading breaks the run and restarts the count.
      runLength = 0;
    }
  }

  if (bestLength < MIN_CONSECUTIVE) return null;

  const hot = samples.slice(bestStart, bestStart + bestLength);
  const peak = Math.max(...hot.map((s) => s.coolantC ?? HOT_C));

  return {
    id: "DRIVE-RAN-HOT",
    severity: "medium",
    title: "Engine ran hot",
    detail: "Coolant temperature stayed above 120 °C for an extended period.",
    likelyCause: "Often a low coolant level, a failing coolant fan or a thermostat stuck closed.",
    evidence: [
      { label: "Consecutive hot readings", value: `${bestLength} samples` },
      { label: "Peak coolant temperature", value: `${peak} °C` },
    ],
  };
}