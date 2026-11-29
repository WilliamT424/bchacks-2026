# Thin drive samples for charting
Size: S

## Why
A long drive has thousands of samples. The old phone can only chart a few hundred.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`. Read it; don't change it.
- The fixed test file below. You don't need PLAN.md.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
Create `src/lib/drive/downsample.ts` exporting:

```ts
export function downsampleSamples(samples: DriveSample[], maxPoints: number): DriveSample[]
```

- Throw a `RangeError` unless `maxPoints` is a whole number of 2 or more.
- If there are `maxPoints` samples or fewer, return a copy of the array.
- Otherwise `step = (samples.length - 1) / (maxPoints - 1)`; return `samples[Math.round(i * step)]` for
  `i` from 0 to `maxPoints - 1`.
- Never change the input.

Rules for the code: pure functions, no React, DOM or Node APIs, no `Date.now()`, no randomness. No new packages.

## Fixed file `tests/unit/drive/downsample.test.ts`
```ts
// Thins a long drive so an old phone can chart it (team update, idea 2).
import { describe, it, expect } from "vitest";
import { downsampleSamples } from "@/lib/drive/downsample";
import type { DriveSample } from "@/lib/drive/types";

const series = (count: number): DriveSample[] => Array.from({ length: count }, (_, i) => ({ t: i }));
const times = (samples: DriveSample[]) => samples.map((s) => s.t);

describe("downsampleSamples", () => {
  it("returns a copy when there are few enough samples", () => {
    const input = series(5);
    const output = downsampleSamples(input, 5);
    expect(output).toEqual(input);
    expect(output).not.toBe(input);
    expect(downsampleSamples([], 2)).toEqual([]);
  });

  it("picks evenly spaced samples and keeps the first and last", () => {
    expect(times(downsampleSamples(series(11), 6))).toEqual([0, 2, 4, 6, 8, 10]);
    expect(times(downsampleSamples(series(10), 4))).toEqual([0, 3, 6, 9]);
    expect(times(downsampleSamples(series(100), 2))).toEqual([0, 99]);
  });

  it("never returns more than maxPoints, or the same sample twice", () => {
    const output = times(downsampleSamples(series(2_700), 300));
    expect(output).toHaveLength(300);
    expect(new Set(output).size).toBe(300);
  });

  it("does not change the input", () => {
    const input = series(20);
    downsampleSamples(input, 3);
    expect(input).toEqual(series(20));
  });

  it.each([1, 0, -3, 2.5, NaN])("rejects maxPoints = %s", (maxPoints) => {
    expect(() => downsampleSamples(series(10), maxPoints)).toThrow(RangeError);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/downsample.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 23:00.

## Result
Merged from `task/2000-140_orch_downsample-drive-samples_230053` by `DESKTOP-2GPTU6O`.
