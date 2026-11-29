# Summarize a test drive
Size: S

## Why
The team's idea 2: a test drive is recorded. The drive screen and report need its headline numbers.

## Read first
- `src/lib/drive/types.ts`: `DriveRecording`, `DriveSample`. Read it; don't change it.
- The fixed test file below. You don't need PLAN.md.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.

## What to change
Create `src/lib/drive/summary.ts` exporting:

```ts
export interface DriveSummary {
  minutes: number;
  distanceKm: number;
  maxSpeedKph: number | null;
  maxCoolantC: number | null;
  sampleCount: number;
  codesSeen: string[];
}
export function summarizeDrive(recording: DriveRecording): DriveSummary
```

- `minutes`: `durationMs / 60000`, rounded to a whole number.
- `distanceKm`: for each pair of neighbouring samples add `mean of the two speedKph × gap in hours`. Skip the pair if
  either speed is missing or the gap `b.t - a.t` is more than 10 000 ms. Round the total to 1 decimal.
- `maxSpeedKph`, `maxCoolantC`: highest value present, or `null` if no sample has it.
- `sampleCount`: number of samples.
- `codesSeen`: every code in any check's `pending` or `stored`, once each, sorted.

Rules for the code: pure functions, no React, DOM or Node APIs, no `Date.now()`, no randomness. No new packages.

## Fixed file `tests/unit/drive/summary.test.ts`
```ts
// Test-drive summary: the headline numbers for one recording (team update, idea 2).
import { describe, it, expect } from "vitest";
import { summarizeDrive } from "@/lib/drive/summary";
import type { DriveRecording, DriveSample } from "@/lib/drive/types";

const drive = (samples: DriveSample[], extra: Partial<DriveRecording> = {}): DriveRecording => ({
  schemaVersion: 1,
  startedAt: "2026-11-28T20:00:00.000Z",
  durationMs: 0,
  samples,
  dtcChecks: [],
  ...extra,
});
const at60 = (count: number): DriveSample[] => Array.from({ length: count }, (_, i) => ({ t: i * 5_000, speedKph: 60 }));

describe("summarizeDrive", () => {
  it("handles an empty recording", () => {
    expect(summarizeDrive(drive([]))).toEqual({
      minutes: 0,
      distanceKm: 0,
      maxSpeedKph: null,
      maxCoolantC: null,
      sampleCount: 0,
      codesSeen: [],
    });
  });

  it("rounds the duration to whole minutes and distance to 0.1 km", () => {
    // 121 samples, 5 s apart, at 60 km/h = 10 minutes = 10 km
    const summary = summarizeDrive(drive(at60(121), { durationMs: 600_000 }));
    expect(summary.minutes).toBe(10);
    expect(summary.distanceKm).toBe(10);
    expect(summary.sampleCount).toBe(121);
    expect(summarizeDrive(drive(at60(5))).distanceKm).toBe(0.3);
  });

  it("averages the two speeds of each pair", () => {
    expect(summarizeDrive(drive([{ t: 0, speedKph: 0 }, { t: 10_000, speedKph: 72 }])).distanceKm).toBe(0.1);
  });

  it("skips pairs with a missing speed or a gap over 10 s", () => {
    expect(summarizeDrive(drive([{ t: 0, speedKph: 100 }, { t: 10_001, speedKph: 100 }])).distanceKm).toBe(0);
    expect(summarizeDrive(drive([{ t: 0, speedKph: 100 }, { t: 5_000 }, { t: 10_000, speedKph: 100 }])).distanceKm).toBe(0);
  });

  it("finds the highest speed and coolant temperature, ignoring missing values", () => {
    const summary = summarizeDrive(drive([{ t: 0, speedKph: 30 }, { t: 1_000, coolantC: -5 }, { t: 2_000, speedKph: 0 }]));
    expect(summary.maxSpeedKph).toBe(30);
    expect(summary.maxCoolantC).toBe(-5);
  });

  it("lists every code seen once, sorted", () => {
    const dtcChecks = [
      { t: 0, pending: ["P0420"], stored: [] },
      { t: 60_000, pending: ["P0171"], stored: ["P0420"] },
    ];
    expect(summarizeDrive(drive([], { dtcChecks })).codesSeen).toEqual(["P0171", "P0420"]);
  });
});
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only new file you write is `src/lib/drive/summary.ts`.

## Claimed
By `DESKTOP-2GPTU6O` at 2026-11-28 22:55.

## Result
Merged from `task/2000-110_orch_drive-summary_225546` by `DESKTOP-2GPTU6O`.
