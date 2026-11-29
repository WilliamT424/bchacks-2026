// Thins a long drive so an old phone can chart it (team update, idea 2).
// Pure TypeScript: no React, DOM, Node APIs, Date.now() or randomness.
import type { DriveSample } from "./types";

/**
 * Returns at most `maxPoints` evenly spaced samples, always including the first and last.
 * With `maxPoints` samples or fewer, returns a copy of the input.
 * Throws a `RangeError` unless `maxPoints` is a whole number of 2 or more.
 * Never mutates the input.
 */
export function downsampleSamples(samples: DriveSample[], maxPoints: number): DriveSample[] {
  if (!Number.isInteger(maxPoints) || maxPoints < 2) {
    throw new RangeError(`maxPoints must be a whole number of 2 or more, got ${maxPoints}`);
  }

  if (samples.length <= maxPoints) {
    return samples.slice();
  }

  const step = (samples.length - 1) / (maxPoints - 1);
  const out: DriveSample[] = new Array(maxPoints);
  for (let i = 0; i < maxPoints; i++) {
    out[i] = samples[Math.round(i * step)];
  }
  return out;
}